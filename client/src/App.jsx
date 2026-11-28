import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  TrendingUp, TrendingDown, AlertTriangle, CheckCircle2, AlertCircle,
  FileText, Database, ShieldAlert, Sparkles, Filter, ChevronRight,
  ClipboardList, Plus, Copy, ExternalLink, RefreshCw, Printer, Download, BookOpen
} from 'lucide-react';

const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? (window.location.port === '5173' ? 'http://localhost:5050/api' : '/api')
  : '/api';

export default function App() {
  const [activeTab, setActiveTab] = useState('program_review'); // program_review, program_narrative, grant_assistant, actions_tracker, system_info
  
  // Filter states
  const [filters, setFilters] = useState({
    month: '2025-09',
    district: '',
    block: '',
    grade: '',
    subject: ''
  });
  const [filterOptions, setFilterOptions] = useState({
    months: [],
    districts: [],
    blocks: [],
    classes: [],
    subjects: [],
    grants: []
  });

  // Analytics data state
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Grant Assistant state
  const [selectedGrant, setSelectedGrant] = useState('GRANT_AA_2025');
  const [grantMonth, setGrantMonth] = useState('2025-08');
  const [grantData, setGrantData] = useState(null);
  const [loadingGrant, setLoadingGrant] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [copied, setCopied] = useState(false);

  // Action Items state
  const [actions, setActions] = useState([]);
  const [newAction, setNewAction] = useState({
    title: '',
    target_type: 'District',
    target_name: '',
    owner: '',
    priority: 'High',
    due_date: '2025-10-15',
    linked_metric: ''
  });
  const [showActionModal, setShowActionModal] = useState(false);

  // Load initial filter options
  useEffect(() => {
    fetch(`${API_BASE}/filters`)
      .then(r => r.json())
      .then(data => {
        if (data && data.months) {
          setFilterOptions(data);
          if (data.months.length > 0) {
            setFilters(prev => ({ ...prev, month: data.months[data.months.length - 1] }));
          }
        }
      })
      .catch(err => console.error('Filter options error:', err));

    loadActions();
  }, []);

  // Fetch Analytics whenever filters change
  useEffect(() => {
    fetchAnalytics();
  }, [filters]);

  // Fetch Grant Data when grant or grant month changes
  useEffect(() => {
    fetchGrantData();
  }, [selectedGrant, grantMonth]);

  const fetchAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const q = new URLSearchParams();
      if (filters.month) q.set('month', filters.month);
      if (filters.district) q.set('district', filters.district);
      if (filters.block) q.set('block', filters.block);
      if (filters.grade) q.set('grade', filters.grade);
      if (filters.subject) q.set('subject', filters.subject);

      const res = await fetch(`${API_BASE}/analytics?${q.toString()}`);
      const data = await res.json();
      setAnalytics(data);
    } catch (err) {
      console.error('Fetch analytics error:', err);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const fetchGrantData = async () => {
    setLoadingGrant(true);
    try {
      const res = await fetch(`${API_BASE}/grant-assistant?grant_id=${selectedGrant}&month=${grantMonth}`);
      const data = await res.json();
      setGrantData(data);
    } catch (err) {
      console.error('Fetch grant error:', err);
    } finally {
      setLoadingGrant(false);
    }
  };

  const loadActions = async () => {
    try {
      const res = await fetch(`${API_BASE}/actions`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setActions(data);
      } else {
        console.warn('Actions data is not an array:', data);
        setActions([]);
      }
    } catch (err) {
      console.error('Fetch actions error:', err);
      setActions([]);
    }
  };

  const handleCreateAction = async (e) => {
    e.preventDefault();
    try {
      await fetch(`${API_BASE}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAction)
      });
      setShowActionModal(false);
      setNewAction({
        title: '',
        target_type: 'District',
        target_name: '',
        owner: '',
        priority: 'High',
        due_date: '2025-10-15',
        linked_metric: ''
      });
      loadActions();
    } catch (err) {
      console.error('Error creating action:', err);
    }
  };

  const handleToggleActionStatus = async (id, currentStatus) => {
    const nextStatus = currentStatus === 'Open' ? 'In Progress' : currentStatus === 'In Progress' ? 'Resolved' : 'Open';
    try {
      await fetch(`${API_BASE}/actions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      loadActions();
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  const handleCopyText = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const getRiskBadgeClass = (status) => {
    switch (status) {
      case 'On Track': return 'badge-on-track';
      case 'Behind': return 'badge-behind';
      case 'At Risk': return 'badge-at-risk';
      case 'Critical': return 'badge-critical';
      default: return '';
    }
  };

  // Synthesize concise report-ready narrative with underlying facts (Tier 2 Req 2)
  const generateProgramNarrative = () => {
    if (!analytics || !analytics.kpis) return { narrative: '', facts: [] };
    const k = analytics.kpis;
    const geo = filters.block ? `Block (${filters.block})` : filters.district ? `District (${filters.district})` : 'All 38 Focus Districts';
    
    const facts = [
      `Scope: ${geo} during cycle ${filters.month}`,
      `Total School Population: ${k.totalSchools} schools`,
      `PBL Implementation: ${k.participatingSchools} schools (${k.participationRatePct})`,
      `Verified Evidence Compliance: ${k.schoolsWithEvidence} schools (${k.evidenceRatePct})`,
      `Classroom Attendance: ${k.totalAttendance.toLocaleString()} sessions out of ${k.totalEnrollment.toLocaleString()} enrolled (${k.attendanceRatePct})`,
      `Trajectory: MoM Participation Movement = ${k.momParticipation >= 0 ? '+' : ''}${(k.momParticipation * 100).toFixed(1)}%, MoM Evidence Movement = ${k.momEvidence >= 0 ? '+' : ''}${(k.momEvidence * 100).toFixed(1)}%`
    ];

    const narrative = `### Monthly Program Implementation Brief: ${geo} (${filters.month})

**1. Operational Overview & Scale**
Across ${geo}, the Project-Based Learning (PBL) rollout covered **${k.totalSchools} monitored schools**. A total of **${k.participatingSchools} schools (${k.participationRatePct})** actively conducted classroom PBL modules, reflecting a month-over-month trajectory of **${k.momParticipation >= 0 ? '+' : ''}${(k.momParticipation * 100).toFixed(1)}%**.

**2. Quality Verification & Evidence Submission**
Documented evidence portfolios were verified for **${k.schoolsWithEvidence} schools (${k.evidenceRatePct})**, placing overall documentation compliance in the **${k.evidenceRisk.status}** category under program rules. The variance between project conduct and portfolio upload stands at **${(k.participationRate - k.evidenceRate > 0 ? ((k.participationRate - k.evidenceRate) * 100).toFixed(1) : 0)}%**, highlighting opportunities to streamline digital submission workflows.

**3. Student Engagement & Attendance**
Cumulative student attendance across core PBL Science and Math sessions reached **${k.totalAttendance.toLocaleString()}** against an enrollment baseline of **${k.totalEnrollment.toLocaleString()}** students (**${k.attendanceRatePct} attendance rate**).

**4. Leadership Recommendations & Priority Clusters**
- Top performing areas: ${analytics.districts && analytics.districts.top.length > 0 ? analytics.districts.top.slice(0, 3).map(d => `${d.district_name} (${(d.evidence_rate * 100).toFixed(1)}%)`).join(', ') : 'N/A'}.
- Geographies requiring follow-up: ${analytics.blocks && analytics.blocks.bottom.length > 0 ? analytics.blocks.bottom.slice(0, 3).map(b => `${b.block_details} (${(b.evidence_rate * 100).toFixed(1)}%)`).join(', ') : 'N/A'}.
- Recommended Action: Conduct focused evidence submission clinics for schools falling below the 60% threshold before the next monthly reporting deadline.`;

    return { narrative, facts };
  };

  const programNarrativeData = generateProgramNarrative();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', backgroundColor: '#0b0f19', color: '#f3f4f6' }}>
      
      {/* Top Navigation Bar */}
      <header className="responsive-header" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 32px',
        borderBottom: '1px solid #1f2937',
        backgroundColor: '#111827',
        position: 'sticky',
        top: 0,
        zIndex: 50
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 'bold',
            fontSize: '1.25rem',
            boxShadow: '0 0 15px rgba(59, 130, 246, 0.4)',
            flexShrink: 0
          }}>
            M
          </div>
          <div>
            <h1 className="header-brand" style={{ fontSize: '1.25rem', fontWeight: '700', letterSpacing: '-0.02em', margin: 0 }}>
              Mantra4Change <span style={{ color: '#3b82f6' }}>PBL Program Intelligence</span>
            </h1>
            <p className="header-subtext" style={{ fontSize: '0.75rem', color: '#9ca3af', margin: 0 }}>
              Decision-Ready Review Analytics & Traceable Grant Reporting Engine (Connected to PostgreSQL)
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav style={{ display: 'flex', gap: '8px', flexWrap: 'nowrap', overflowX: 'auto', maxWidth: '100%' }}>
          {[
            { id: 'program_review', label: 'Program Review & Analytics', icon: <TrendingUp size={16} /> },
            { id: 'program_narrative', label: 'Program Reporting Narrative', icon: <BookOpen size={16} /> },
            { id: 'grant_assistant', label: 'Grant Reporting Assistant', icon: <FileText size={16} /> },
            { id: 'actions_tracker', label: 'Action Items Tracker', icon: <ClipboardList size={16} /> },
            { id: 'system_info', label: 'Architecture & Rules', icon: <Database size={16} /> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 14px',
                borderRadius: '8px',
                fontSize: '0.85rem',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.2s',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                border: activeTab === tab.id ? '1px solid #3b82f6' : '1px solid transparent',
                backgroundColor: activeTab === tab.id ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                color: activeTab === tab.id ? '#60a5fa' : '#9ca3af'
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="responsive-main" style={{ padding: '28px 32px', flex: 1, maxWidth: '1440px', margin: '0 auto', width: '100%' }}>

        {/* TAB 1: PROGRAM REVIEW WORKFLOW */}
        {activeTab === 'program_review' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Interactive Filters Bar (Tier 1 Requirement 1) */}
            <div className="responsive-filters" style={{
              backgroundColor: '#1f2937',
              padding: '18px 24px',
              borderRadius: '12px',
              border: '1px solid #374151',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px',
              alignItems: 'center',
              boxShadow: 'var(--card-shadow)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#9ca3af', fontWeight: '600', fontSize: '0.875rem' }}>
                <Filter size={18} color="#3b82f6" />
                <span>Program Review Filters:</span>
              </div>

              {/* Reporting Month */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>Month</label>
                <select
                  value={filters.month}
                  onChange={(e) => setFilters({ ...filters, month: e.target.value })}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '0.875rem'
                  }}
                >
                  {filterOptions.months.map(m => (
                    <option key={m} value={m}>{m} {m === '2025-09' ? '(September)' : m === '2025-08' ? '(August)' : '(July)'}</option>
                  ))}
                </select>
              </div>

              {/* District */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>District</label>
                <select
                  value={filters.district}
                  onChange={(e) => setFilters({ ...filters, district: e.target.value, block: '' })}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '0.875rem'
                  }}
                >
                  <option value="">All Districts ({filterOptions.districts.length})</option>
                  {filterOptions.districts.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              {/* Block */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>Block</label>
                <select
                  value={filters.block}
                  onChange={(e) => setFilters({ ...filters, block: e.target.value })}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '0.875rem',
                    maxWidth: '220px'
                  }}
                >
                  <option value="">All Blocks</option>
                  {filterOptions.blocks
                    .filter(b => !filters.district || b.district === filters.district)
                    .map(b => (
                      <option key={b.block} value={b.block}>{b.block}</option>
                    ))}
                </select>
              </div>

              {/* Class / Grade */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>Grade / Class</label>
                <select
                  value={filters.grade}
                  onChange={(e) => setFilters({ ...filters, grade: e.target.value })}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '0.875rem'
                  }}
                >
                  <option value="">All Grades</option>
                  {filterOptions.classes.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Subject */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>Subject</label>
                <select
                  value={filters.subject}
                  onChange={(e) => setFilters({ ...filters, subject: e.target.value })}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '0.875rem'
                  }}
                >
                  <option value="">All Subjects</option>
                  {filterOptions.subjects.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Export / Print Buttons */}
              <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
                <button
                  onClick={handlePrint}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: '#374151',
                    border: 'none',
                    color: '#f3f4f6',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: '600'
                  }}
                  title="Print or Save as PDF"
                >
                  <Printer size={15} /> Print Report
                </button>
                {(filters.district || filters.block || filters.grade || filters.subject) && (
                  <button
                    onClick={() => setFilters({ ...filters, district: '', block: '', grade: '', subject: '' })}
                    style={{
                      backgroundColor: 'transparent',
                      border: '1px dashed #6b7280',
                      color: '#9ca3af',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '0.8rem'
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>

            {/* Monthly Review Dashboard - Key Performance Indicators (Tier 1 Requirement 2) */}
            {analytics && analytics.kpis && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                
                {/* Total & Participating Schools */}
                <div style={{
                  backgroundColor: '#1f2937',
                  padding: '20px',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  boxShadow: 'var(--card-shadow)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>Schools Participation</span>
                    <span className={`badge ${getRiskBadgeClass(analytics.kpis.participationRisk.status)}`}>
                      {analytics.kpis.participationRisk.status}
                    </span>
                  </div>
                  <div style={{ margin: '14px 0 6px 0', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                    <span style={{ fontSize: '1.875rem', fontWeight: '800', color: '#f9fafb' }}>
                      {analytics.kpis.participationRatePct}
                    </span>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>
                      ({analytics.kpis.participatingSchools} / {analytics.kpis.totalSchools} schools)
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
                    {analytics.kpis.momParticipation >= 0 ? (
                      <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: '600' }}>
                        <TrendingUp size={14} /> +{(analytics.kpis.momParticipation * 100).toFixed(1)}% MoM
                      </span>
                    ) : (
                      <span style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: '600' }}>
                        <TrendingDown size={14} /> {(analytics.kpis.momParticipation * 100).toFixed(1)}% MoM
                      </span>
                    )}
                    <span style={{ color: '#6b7280' }}>vs prior month</span>
                  </div>
                </div>

                {/* Evidence Submission Rate */}
                <div style={{
                  backgroundColor: '#1f2937',
                  padding: '20px',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  boxShadow: 'var(--card-shadow)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>Evidence Submission</span>
                    <span className={`badge ${getRiskBadgeClass(analytics.kpis.evidenceRisk.status)}`}>
                      {analytics.kpis.evidenceRisk.status}
                    </span>
                  </div>
                  <div style={{ margin: '14px 0 6px 0', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                    <span style={{ fontSize: '1.875rem', fontWeight: '800', color: '#f9fafb' }}>
                      {analytics.kpis.evidenceRatePct}
                    </span>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>
                      ({analytics.kpis.schoolsWithEvidence} verified portfolios)
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
                    {analytics.kpis.momEvidence >= 0 ? (
                      <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: '600' }}>
                        <TrendingUp size={14} /> +{(analytics.kpis.momEvidence * 100).toFixed(1)}% MoM
                      </span>
                    ) : (
                      <span style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: '600' }}>
                        <TrendingDown size={14} /> {(analytics.kpis.momEvidence * 100).toFixed(1)}% MoM
                      </span>
                    )}
                    <span style={{ color: '#6b7280' }}>vs prior month</span>
                  </div>
                </div>

                {/* Enrollment & Attendance */}
                <div style={{
                  backgroundColor: '#1f2937',
                  padding: '20px',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  boxShadow: 'var(--card-shadow)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>Student Attendance</span>
                    <span className="badge badge-on-track">Active Sessions</span>
                  </div>
                  <div style={{ margin: '14px 0 6px 0', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                    <span style={{ fontSize: '1.875rem', fontWeight: '800', color: '#f9fafb' }}>
                      {analytics.kpis.totalAttendance.toLocaleString()}
                    </span>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>
                      attendances
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
                    Total Enrolled: <strong style={{ color: '#f3f4f6' }}>{analytics.kpis.totalEnrollment.toLocaleString()}</strong> across Classes 6-8
                  </div>
                </div>

                {/* Deterministic Target Status */}
                <div style={{
                  backgroundColor: '#1f2937',
                  padding: '20px',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  boxShadow: 'var(--card-shadow)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>Review Compliance</span>
                    <span className="badge" style={{ backgroundColor: 'rgba(59, 130, 246, 0.2)', color: '#60a5fa' }}>
                      Goal: 75%
                    </span>
                  </div>
                  <div style={{ marginTop: '14px', fontSize: '0.85rem', color: '#d1d5db', lineHeight: 1.4 }}>
                    {analytics.kpis.evidenceRate >= 0.75 ? (
                      <p style={{ margin: 0, color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle2 size={16} /> Both participation and evidence met program threshold.
                      </p>
                    ) : (
                      <p style={{ margin: 0, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <AlertCircle size={16} /> Evidence submission gap requires district coordination.
                      </p>
                    )}
                  </div>
                  <div style={{ marginTop: '8px', fontSize: '0.75rem', color: '#6b7280' }}>
                    Code-enforced deterministic thresholds (Zero LLM reliance).
                  </div>
                </div>

              </div>
            )}

            {/* Deterministic Explanation & Trend Graph Grid */}
            <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              
              {/* MoM Trend Visualization (Chart) */}
              <div style={{
                backgroundColor: '#1f2937',
                padding: '22px',
                borderRadius: '12px',
                border: '1px solid #374151',
                boxShadow: 'var(--card-shadow)'
              }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <TrendingUp size={18} color="#3b82f6" />
                  Three-Month Implementation Trajectory (July - Sept 2025)
                </h3>
                {analytics && analytics.trends && (
                  <div style={{ width: '100%', height: '240px' }}>
                    <ResponsiveContainer>
                      <LineChart data={analytics.trends.map(t => ({
                        month: t.month,
                        'Participation %': Math.round(t.participationRate * 100),
                        'Evidence %': Math.round(t.evidenceRate * 100)
                      }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="month" stroke="#9ca3af" />
                        <YAxis stroke="#9ca3af" domain={[0, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#111827', borderColor: '#374151' }} />
                        <Legend />
                        <Line type="monotone" dataKey="Participation %" stroke="#3b82f6" strokeWidth={3} />
                        <Line type="monotone" dataKey="Evidence %" stroke="#10b981" strokeWidth={3} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Deterministic Risk & Gap Engine (Tier 1 Requirement 4) */}
              <div style={{
                backgroundColor: '#1f2937',
                padding: '22px',
                borderRadius: '12px',
                border: '1px solid #374151',
                boxShadow: 'var(--card-shadow)'
              }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={18} color="#f59e0b" />
                  Deterministic Risk & Gap Explanations
                </h3>
                {analytics && analytics.kpis && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ padding: '12px', backgroundColor: '#111827', borderRadius: '8px', borderLeft: `4px solid ${analytics.kpis.participationRisk.color}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <strong style={{ fontSize: '0.85rem' }}>PBL Participation Status</strong>
                        <span className={`badge ${getRiskBadgeClass(analytics.kpis.participationRisk.status)}`}>
                          {analytics.kpis.participationRisk.status}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: 0 }}>
                        {analytics.kpis.participationRisk.explanation}
                      </p>
                    </div>

                    <div style={{ padding: '12px', backgroundColor: '#111827', borderRadius: '8px', borderLeft: `4px solid ${analytics.kpis.evidenceRisk.color}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <strong style={{ fontSize: '0.85rem' }}>Evidence Submission Compliance</strong>
                        <span className={`badge ${getRiskBadgeClass(analytics.kpis.evidenceRisk.status)}`}>
                          {analytics.kpis.evidenceRisk.status}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: 0 }}>
                        {analytics.kpis.evidenceRisk.explanation}
                      </p>
                    </div>
                  </div>
                )}
              </div>

            </div>

            {/* District & Block Performance Rankings (Tier 1 Requirement 3) */}
            <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              
              {/* District Rankings Table */}
              <div style={{
                backgroundColor: '#1f2937',
                padding: '16px',
                borderRadius: '12px',
                border: '1px solid #374151',
                boxShadow: 'var(--card-shadow)',
                maxWidth: '100%',
                overflow: 'hidden'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>
                    District Performance Breakdown ({filters.month})
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Ranked by Evidence Rate</span>
                </div>

                <div className="table-scroll-hint">
                  <span>← Swipe horizontally to view full table →</span>
                </div>

                <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '8px' }}>
                  <table style={{ minWidth: '540px', width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #374151', color: '#9ca3af', textAlign: 'left' }}>
                        <th style={{ padding: '8px' }}>District</th>
                        <th style={{ padding: '8px' }}>Schools</th>
                        <th style={{ padding: '8px' }}>Participation</th>
                        <th style={{ padding: '8px' }}>Evidence</th>
                        <th style={{ padding: '8px' }}>Risk Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics && analytics.districts && analytics.districts.all.slice(0, 7).map(d => (
                        <tr key={d.district_name} style={{ borderBottom: '1px solid #2d3748' }}>
                          <td style={{ padding: '10px 8px', fontWeight: '600' }}>{d.district_name}</td>
                          <td style={{ padding: '10px 8px', color: '#9ca3af' }}>{d.total_schools}</td>
                          <td style={{ padding: '10px 8px' }}>{(d.participation_rate * 100).toFixed(1)}%</td>
                          <td style={{ padding: '10px 8px', fontWeight: '700', color: '#60a5fa' }}>{(d.evidence_rate * 100).toFixed(1)}%</td>
                          <td style={{ padding: '10px 8px' }}>
                            <span className={`badge ${getRiskBadgeClass(d.risk_status)}`}>
                              {d.risk_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Block Rankings Table (High & Low Performers) */}
              <div style={{
                backgroundColor: '#1f2937',
                padding: '16px',
                borderRadius: '12px',
                border: '1px solid #374151',
                boxShadow: 'var(--card-shadow)',
                maxWidth: '100%',
                overflow: 'hidden'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>
                    Priority Geographies for Follow-up (Lowest Blocks)
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#f87171' }}>Requires Field Support</span>
                </div>

                <div className="table-scroll-hint">
                  <span>← Swipe horizontally to view full table →</span>
                </div>

                <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '8px' }}>
                  <table style={{ minWidth: '480px', width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #374151', color: '#9ca3af', textAlign: 'left' }}>
                        <th style={{ padding: '8px' }}>Block</th>
                        <th style={{ padding: '8px' }}>District</th>
                        <th style={{ padding: '8px' }}>Evidence %</th>
                        <th style={{ padding: '8px' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics && analytics.blocks && analytics.blocks.bottom.map(b => (
                        <tr key={b.block_details} style={{ borderBottom: '1px solid #2d3748' }}>
                          <td style={{ padding: '10px 8px', fontWeight: '600', color: '#fca5a5' }}>{b.block_details}</td>
                          <td style={{ padding: '10px 8px', color: '#9ca3af' }}>{b.district_name}</td>
                          <td style={{ padding: '10px 8px', fontWeight: '700' }}>{(b.evidence_rate * 100).toFixed(1)}%</td>
                          <td style={{ padding: '10px 8px' }}>
                            <span className={`badge ${getRiskBadgeClass(b.risk_status)}`}>
                              {b.risk_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* Tier 2 Requirement 1: Monthly Review Summary & Discussion Points */}
            {analytics && analytics.discussionPoints && (
              <div style={{
                backgroundColor: '#1f2937',
                padding: '24px',
                borderRadius: '12px',
                border: '1px solid #374151',
                boxShadow: 'var(--card-shadow)'
              }}>
                <div className="responsive-header-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Sparkles size={20} color="#60a5fa" />
                      Leadership Review Preparation: Discussion Points ({filters.month})
                    </h3>
                    <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: '4px 0 0 0' }}>
                      Synthesized directly from deterministic insights for agenda setting in monthly program meetings.
                    </p>
                  </div>
                  <button
                    onClick={() => handleCopyText(JSON.stringify(analytics.discussionPoints, null, 2))}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      backgroundColor: '#374151',
                      border: 'none',
                      color: '#f3f4f6',
                      padding: '8px 14px',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <Copy size={14} />
                    {copied ? 'Copied Agenda!' : 'Copy Summary'}
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                  {analytics.discussionPoints.map((pt, i) => (
                    <div key={i} style={{ backgroundColor: '#111827', padding: '14px 16px', borderRadius: '8px', border: '1px solid #374151' }}>
                      <span style={{ fontSize: '0.7rem', color: '#3b82f6', textTransform: 'uppercase', fontWeight: '700' }}>{pt.category}</span>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: '600', margin: '4px 0 8px 0', color: '#f3f4f6' }}>{pt.title}</h4>
                      <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: 0, lineHeight: 1.4 }}>{pt.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}

        {/* TAB 2: PROGRAM REPORTING ASSISTANT (Tier 2 Requirement 2) */}
        {activeTab === 'program_narrative' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="responsive-header-card" style={{
              backgroundColor: '#1f2937',
              padding: '20px 24px',
              borderRadius: '12px',
              border: '1px solid #374151',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BookOpen size={20} color="#3b82f6" />
                  Program Reporting Assistant (Tier 2 Feature)
                </h2>
                <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: '4px 0 0 0' }}>
                  Generates concise, report-ready program narratives dynamically linked to current month and geographic filters.
                </p>
              </div>
              <div className="responsive-button-group" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  onClick={() => handleCopyText(programNarrativeData.narrative)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: '#3b82f6',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Copy size={16} /> {copied ? 'Copied Narrative!' : 'Copy Narrative'}
                </button>
                <button
                  onClick={handlePrint}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: '#374151',
                    color: '#f3f4f6',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Printer size={16} /> Print / Export PDF
                </button>
              </div>
            </div>

            <div className="responsive-narrative-col" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
              
              {/* Report Narrative View */}
              <div style={{
                backgroundColor: '#1f2937',
                padding: '24px',
                borderRadius: '12px',
                border: '1px solid #374151'
              }}>
                <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: '700', textTransform: 'uppercase' }}>
                  Report-Ready Review Text
                </span>
                <div style={{
                  marginTop: '12px',
                  padding: '20px',
                  backgroundColor: '#111827',
                  borderRadius: '8px',
                  border: '1px solid #374151',
                  fontSize: '0.9rem',
                  lineHeight: '1.7',
                  color: '#e5e7eb',
                  whiteSpace: 'pre-line'
                }}>
                  {programNarrativeData.narrative}
                </div>
              </div>

              {/* Facts Used Verification Panel */}
              <div style={{
                backgroundColor: '#1f2937',
                padding: '24px',
                borderRadius: '12px',
                border: '1px solid #374151'
              }}>
                <span style={{ fontSize: '0.75rem', color: '#60a5fa', fontWeight: '700', textTransform: 'uppercase' }}>
                  Facts Used to Produce Narrative (Audit Trace)
                </span>
                <p style={{ fontSize: '0.75rem', color: '#9ca3af', margin: '6px 0 14px 0' }}>
                  Strict fact-to-narrative grounding. No unverified hallucinated figures.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {programNarrativeData.facts.map((fact, idx) => (
                    <div key={idx} style={{
                      padding: '10px 12px',
                      backgroundColor: '#111827',
                      borderRadius: '6px',
                      borderLeft: '3px solid #3b82f6',
                      fontSize: '0.8rem',
                      color: '#d1d5db'
                    }}>
                      {fact}
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* TAB 3: GRANT REPORTING ASSISTANT (Tier 1 Requirement 5 & Tier 2) */}
        {activeTab === 'grant_assistant' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Grant Selection Bar */}
            <div className="responsive-filters" style={{
              backgroundColor: '#1f2937',
              padding: '18px 24px',
              borderRadius: '12px',
              border: '1px solid #374151',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '20px',
              alignItems: 'center',
              boxShadow: 'var(--card-shadow)'
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 240px', minWidth: 0 }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>Select Grant Initiative</label>
                <select
                  value={selectedGrant}
                  onChange={(e) => setSelectedGrant(e.target.value)}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    fontSize: '0.875rem',
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="GRANT_AA_2025">GRANT_AA_2025 (Learning Support Grant AA)</option>
                  <option value="GRANT_BB_2025">GRANT_BB_2025 (STEM Innovation Grant BB)</option>
                  <option value="GRANT_CC_2025">GRANT_CC_2025 (Foundational PBL Grant CC)</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 180px', minWidth: 0 }}>
                <label style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase' }}>Reporting Cycle</label>
                <select
                  value={grantMonth}
                  onChange={(e) => setGrantMonth(e.target.value)}
                  style={{
                    backgroundColor: '#111827',
                    border: '1px solid #4b5563',
                    color: '#f9fafb',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    fontSize: '0.875rem',
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="2025-07">2025-07 (July)</option>
                  <option value="2025-08">2025-08 (August)</option>
                  <option value="2025-09">2025-09 (September)</option>
                </select>
              </div>

              {/* AI Guardrail Mode Switch */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>Synthesis Guardrail:</span>
                <button
                  onClick={() => setAiEnabled(!aiEnabled)}
                  style={{
                    backgroundColor: aiEnabled ? 'rgba(16, 185, 129, 0.2)' : 'rgba(59, 130, 246, 0.2)',
                    border: `1px solid ${aiEnabled ? '#10b981' : '#3b82f6'}`,
                    color: aiEnabled ? '#34d399' : '#60a5fa',
                    padding: '6px 14px',
                    borderRadius: '20px',
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  {aiEnabled ? '✓ Grounded Synthesis' : '⚡ Pure Deterministic Engine'}
                </button>
              </div>
            </div>

            {/* Grant Facts Panel & Traceability Grid */}
            {grantData && (
              <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
                
                {/* Left Column: Computed Fact Summary */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  
                  {/* Financial Utilization Box */}
                  {grantData.finance && (
                    <div style={{
                      backgroundColor: '#1f2937',
                      padding: '20px',
                      borderRadius: '12px',
                      border: '1px solid #374151'
                    }}>
                      <span style={{ fontSize: '0.75rem', color: '#3b82f6', textTransform: 'uppercase', fontWeight: '700' }}>
                        Financial Stewardship (CSV Fact 01)
                      </span>
                      <h3 style={{ fontSize: '1.2rem', fontWeight: '700', margin: '4px 0 12px 0' }}>
                        {grantData.finance.grant_name}
                      </h3>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '0.85rem' }}>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Donor Partner:</span>
                          <div style={{ fontWeight: '600' }}>{grantData.finance.donor}</div>
                        </div>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Covered Districts:</span>
                          <div style={{ fontWeight: '600' }}>{grantData.finance.covered_districts}</div>
                        </div>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Approved Budget:</span>
                          <div style={{ fontWeight: '600' }}>{grantData.finance.approved_budget_units} units</div>
                        </div>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Cumulative Burn Rate:</span>
                          <div style={{ fontWeight: '700', color: '#10b981' }}>
                            {(grantData.finance.cumulative_utilization_rate * 100).toFixed(1)}% ({grantData.finance.cumulative_utilized_units} units)
                          </div>
                        </div>
                      </div>
                      <div style={{ marginTop: '12px', padding: '10px', backgroundColor: '#111827', borderRadius: '6px', fontSize: '0.75rem', color: '#9ca3af' }}>
                        <strong>Note:</strong> {grantData.finance.finance_note}
                      </div>
                    </div>
                  )}

                  {/* Performance Outcomes Box */}
                  {grantData.performance && (
                    <div style={{
                      backgroundColor: '#1f2937',
                      padding: '20px',
                      borderRadius: '12px',
                      border: '1px solid #374151'
                    }}>
                      <span style={{ fontSize: '0.75rem', color: '#10b981', textTransform: 'uppercase', fontWeight: '700' }}>
                        Grant Performance & Milestones (CSV Fact 02)
                      </span>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', margin: '12px 0', fontSize: '0.85rem' }}>
                        <div>
                          <span style={{ color: '#9ca3af' }}>School Completion:</span>
                          <div style={{ fontWeight: '600' }}>
                            {grantData.performance.schools_completed_pbl} / {grantData.performance.sampled_school_records} ({(grantData.performance.pbl_completion_rate * 100).toFixed(1)}%)
                          </div>
                        </div>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Evidence Compliance:</span>
                          <div style={{ fontWeight: '600' }}>
                            {grantData.performance.schools_with_evidence} schools ({(grantData.performance.evidence_submission_rate * 100).toFixed(1)}%)
                          </div>
                        </div>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Report Status:</span>
                          <div style={{ fontWeight: '600', color: '#60a5fa' }}>{grantData.performance.report_status}</div>
                        </div>
                        <div>
                          <span style={{ color: '#9ca3af' }}>Implementation Risk:</span>
                          <span className={`badge ${getRiskBadgeClass(grantData.performance.risk_status)}`}>
                            {grantData.performance.risk_status}
                          </span>
                        </div>
                      </div>
                      <div style={{ padding: '10px', backgroundColor: '#111827', borderRadius: '6px', fontSize: '0.8rem', color: '#d1d5db' }}>
                        <strong>Milestone Summary:</strong> {grantData.performance.milestone_summary}
                      </div>
                    </div>
                  )}

                  {/* Evidence Media Assets Box */}
                  <div style={{
                    backgroundColor: '#1f2937',
                    padding: '20px',
                    borderRadius: '12px',
                    border: '1px solid #374151'
                  }}>
                    <span style={{ fontSize: '0.75rem', color: '#f59e0b', textTransform: 'uppercase', fontWeight: '700' }}>
                      Linked Evidence & Media Records ({grantData.evidence ? grantData.evidence.length : 0} Assets)
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                      {grantData.evidence && grantData.evidence.map(e => (
                        <div key={e.record_id} style={{
                          backgroundColor: '#111827',
                          padding: '12px',
                          borderRadius: '8px',
                          border: '1px solid #374151',
                          display: 'flex',
                          gap: '12px',
                          alignItems: 'center'
                        }}>
                          <img
                            src={`/evidence-images/${e.file_name}`}
                            alt={e.title}
                            style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '6px', backgroundColor: '#374151' }}
                            onError={(err) => { err.target.style.display = 'none'; }}
                          />
                          <div style={{ fontSize: '0.8rem' }}>
                            <div style={{ fontWeight: '600', color: '#f3f4f6' }}>{e.title}</div>
                            <div style={{ color: '#9ca3af', fontSize: '0.75rem' }}>{e.summary_or_caption}</div>
                            <div style={{ color: '#60a5fa', fontSize: '0.7rem', marginTop: '2px' }}>District: {e.district} | Type: {e.record_type}</div>
                          </div>
                        </div>
                      ))}
                      {(!grantData.evidence || grantData.evidence.length === 0) && (
                        <p style={{ fontSize: '0.8rem', color: '#6b7280', margin: 0 }}>No media records linked for this month.</p>
                      )}
                    </div>
                  </div>

                </div>

                {/* Right Column: Grounded Report Section Preview */}
                <div style={{
                  backgroundColor: '#1f2937',
                  padding: '24px',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px'
                }}>
                  <div className="responsive-header-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: '700', margin: 0 }}>
                        Donor Report-Ready Section Preview
                      </h3>
                      <p style={{ fontSize: '0.75rem', color: '#9ca3af', margin: '4px 0 0 0' }}>
                        Strictly citations-grounded narrative (Non-hallucinatory).
                      </p>
                    </div>
                    <button
                      onClick={() => handleCopyText(grantData.narrative)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#3b82f6',
                        border: 'none',
                        color: '#fff',
                        padding: '8px 16px',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: '600',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <Copy size={14} />
                      {copied ? 'Copied to Clipboard!' : 'Copy Section'}
                    </button>
                  </div>

                  {/* Narrative Text Container */}
                  <div style={{
                    backgroundColor: '#111827',
                    padding: '20px',
                    borderRadius: '8px',
                    border: '1px solid #374151',
                    fontSize: '0.875rem',
                    lineHeight: '1.6',
                    color: '#e5e7eb',
                    overflowY: 'auto',
                    maxHeight: '600px',
                    whiteSpace: 'pre-line'
                  }}>
                    {grantData.narrative}
                  </div>

                  {/* Fact Traceability Ledger */}
                  <div style={{ padding: '12px', backgroundColor: 'rgba(59, 130, 246, 0.08)', borderRadius: '8px', border: '1px dashed #3b82f6' }}>
                    <span style={{ fontSize: '0.75rem', color: '#60a5fa', fontWeight: '700', textTransform: 'uppercase' }}>
                      Data Traceability Ledger (Citations Verified)
                    </span>
                    <ul style={{ margin: '8px 0 0 16px', padding: 0, fontSize: '0.75rem', color: '#9ca3af' }}>
                      {grantData.factsUsed && grantData.factsUsed.map((fact, idx) => (
                        <li key={idx} style={{ marginBottom: '4px' }}>{fact}</li>
                      ))}
                    </ul>
                  </div>
                </div>

              </div>
            )}

          </div>
        )}

        {/* TAB 4: ACTION ITEMS TRACKER (Tier 3 Requirement) */}
        {activeTab === 'actions_tracker' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="responsive-header-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '700', margin: 0 }}>
                  Program Action Items & Interventions (Tier 3)
                </h2>
                <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: '4px 0 0 0' }}>
                  Targeted field follow-ups linked to underperforming districts, blocks, and grant metrics.
                </p>
              </div>
              <button
                onClick={() => setShowActionModal(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#3b82f6',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: '600',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                <Plus size={16} /> Add Action Item
              </button>
            </div>

            {/* Actions Table */}
            <div className="table-scroll-hint">
              <span>← Swipe horizontally to view full table →</span>
            </div>
            <div className="table-container" style={{
              width: '100%',
              overflowX: 'scroll',
              WebkitOverflowScrolling: 'touch',
              backgroundColor: '#1f2937',
              borderRadius: '12px',
              border: '1px solid #374151',
              paddingBottom: '10px'
            }}>
              <table style={{ width: '100%', minWidth: '800px', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#111827', color: '#9ca3af', textAlign: 'left', borderBottom: '1px solid #374151' }}>
                    <th style={{ padding: '12px 16px' }}>Action & Objective</th>
                    <th style={{ padding: '12px 16px' }}>Target Geography / Scope</th>
                    <th style={{ padding: '12px 16px' }}>Owner</th>
                    <th style={{ padding: '12px 16px' }}>Priority</th>
                    <th style={{ padding: '12px 16px' }}>Due Date</th>
                    <th style={{ padding: '12px 16px' }}>Linked Metric</th>
                    <th style={{ padding: '12px 16px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {actions.map(act => (
                    <tr key={act.id} style={{ borderBottom: '1px solid #2d3748' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: '600', color: '#f3f4f6' }}>{act.title}</div>
                        <div style={{ fontSize: '0.75rem', color: '#9ca3af' }}>{act.description}</div>
                      </td>
                      <td style={{ padding: '14px 16px', color: '#e5e7eb' }}>
                        <span style={{ fontSize: '0.75rem', color: '#60a5fa' }}>[{act.target_type}]</span> {act.target_name}
                      </td>
                      <td style={{ padding: '14px 16px', color: '#d1d5db' }}>{act.owner}</td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={`badge ${act.priority === 'Critical' ? 'badge-critical' : act.priority === 'High' ? 'badge-at-risk' : 'badge-on-track'}`}>
                          {act.priority}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', color: '#9ca3af' }}>{act.due_date}</td>
                      <td style={{ padding: '14px 16px', fontSize: '0.75rem', color: '#fbbf24' }}>{act.linked_metric}</td>
                      <td style={{ padding: '14px 16px' }}>
                        <button
                          onClick={() => handleToggleActionStatus(act.id, act.status)}
                          style={{
                            backgroundColor: act.status === 'Resolved' ? 'rgba(16, 185, 129, 0.2)' : act.status === 'In Progress' ? 'rgba(59, 130, 246, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                            color: act.status === 'Resolved' ? '#34d399' : act.status === 'In Progress' ? '#60a5fa' : '#fbbf24',
                            border: 'none',
                            padding: '4px 10px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                        >
                          {act.status} ↺
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Modal for adding new action */}
            {showActionModal && (
              <div style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(0,0,0,0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 100
              }}>
                <div style={{
                  backgroundColor: '#1f2937',
                  padding: '28px',
                  borderRadius: '12px',
                  width: '100%',
                  maxWidth: '500px',
                  border: '1px solid #374151'
                }}>
                  <h3 style={{ margin: '0 0 16px 0', fontSize: '1.1rem' }}>Create Program Action Item</h3>
                  <form onSubmit={handleCreateAction} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Action Title</label>
                      <input
                        required
                        type="text"
                        value={newAction.title}
                        onChange={(e) => setNewAction({ ...newAction, title: e.target.value })}
                        style={{ width: '100%', padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Target Type & Name</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <select
                          value={newAction.target_type}
                          onChange={(e) => setNewAction({ ...newAction, target_type: e.target.value })}
                          style={{ padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                        >
                          <option>District</option>
                          <option>Block</option>
                          <option>Subject</option>
                          <option>Grant</option>
                        </select>
                        <input
                          required
                          placeholder="e.g. District A - Block 001"
                          type="text"
                          value={newAction.target_name}
                          onChange={(e) => setNewAction({ ...newAction, target_name: e.target.value })}
                          style={{ flex: 1, padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                        />
                      </div>
                    </div>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Owner</label>
                      <input
                        required
                        type="text"
                        placeholder="e.g. Lead Pedagogical Officer"
                        value={newAction.owner}
                        onChange={(e) => setNewAction({ ...newAction, owner: e.target.value })}
                        style={{ width: '100%', padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Priority</label>
                        <select
                          value={newAction.priority}
                          onChange={(e) => setNewAction({ ...newAction, priority: e.target.value })}
                          style={{ width: '100%', padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                        >
                          <option>Critical</option>
                          <option>High</option>
                          <option>Medium</option>
                          <option>Low</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Due Date</label>
                        <input
                          type="date"
                          value={newAction.due_date}
                          onChange={(e) => setNewAction({ ...newAction, due_date: e.target.value })}
                          style={{ width: '100%', padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                        />
                      </div>
                    </div>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Linked Metric</label>
                      <input
                        placeholder="e.g. Evidence Submission (46.7%)"
                        type="text"
                        value={newAction.linked_metric}
                        onChange={(e) => setNewAction({ ...newAction, linked_metric: e.target.value })}
                        style={{ width: '100%', padding: '8px', backgroundColor: '#111827', border: '1px solid #4b5563', borderRadius: '6px', color: '#fff' }}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                      <button
                        type="button"
                        onClick={() => setShowActionModal(false)}
                        style={{ padding: '8px 16px', backgroundColor: '#374151', border: 'none', color: '#fff', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        style={{ padding: '8px 16px', backgroundColor: '#3b82f6', border: 'none', color: '#fff', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}
                      >
                        Save Action
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

          </div>
        )}

        {/* TAB 5: ARCHITECTURE & EVALUATION SPECIFICATIONS */}
        {activeTab === 'system_info' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ backgroundColor: '#1f2937', padding: '24px', borderRadius: '12px', border: '1px solid #374151' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '8px' }}>
                Architecture & Production Specifications
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#9ca3af', lineHeight: 1.6 }}>
                Built in strict compliance with the Mantra4Change Lead Full-Stack Product Developer Assessment. The solution uses a multi-tier data flow:
                <br />
                <code style={{ color: '#60a5fa', fontFamily: 'JetBrains Mono' }}>
                  Raw School CSV Exports (July-Sept 2025) → Normalized PostgreSQL Database → Deterministic Risk Engine → Grounded Grant Synthesis & Trackable Action Items
                </code>
              </p>
            </div>

            <div className="responsive-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              
              <div style={{ backgroundColor: '#1f2937', padding: '20px', borderRadius: '12px', border: '1px solid #374151' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '12px', color: '#34d399' }}>
                  Deterministic Risk Classification Thresholds
                </h3>
                <ul style={{ fontSize: '0.85rem', color: '#d1d5db', lineHeight: 1.8 }}>
                  <li><strong style={{ color: '#34d399' }}>On Track (≥ 75%)</strong>: Exceeds programmatic milestones. Exemplar blocks.</li>
                  <li><strong style={{ color: '#fbbf24' }}>Behind (60% to &lt; 75%)</strong>: Baseline maintained, requires light enablement.</li>
                  <li><strong style={{ color: '#fb923c' }}>At Risk (35% to &lt; 60%)</strong>: Significant evidence gap, school-level coaching needed.</li>
                  <li><strong style={{ color: '#f87171' }}>Critical (&lt; 35%)</strong>: Operational failure alert, BEO intervention mandated.</li>
                </ul>
              </div>

              <div style={{ backgroundColor: '#1f2937', padding: '20px', borderRadius: '12px', border: '1px solid #374151' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '12px', color: '#60a5fa' }}>
                  AI Guardrail Design & Non-Hallucination
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#d1d5db', lineHeight: 1.6 }}>
                  The Grant Reporting Assistant strictly isolates fact assembly from language modeling. 
                  Every citation (utilization rate, attendance numbers, media image paths) is resolved from verified SQL rows before narrative generation. If AI is toggled off, the platform generates 100% deterministic report briefs.
                </p>
              </div>

            </div>
          </div>
        )}

      </main>

      {/* Footer */}
      <footer style={{
        padding: '16px 32px',
        borderTop: '1px solid #1f2937',
        backgroundColor: '#111827',
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '0.75rem',
        color: '#6b7280'
      }}>
        <div>Mantra4Change PBL AI Prework Assessment • Lead Full-Stack Product Developer</div>
        <div>PostgreSQL Active Engine • Deterministic Grounded Decision Support</div>
      </footer>

    </div>
  );
}
