import React from 'react';
import {
  monoStyle,
  formatNumber,
  formatTaskTypeLabel,
  formatProviderLabel,
  formatAiStatusLabel,
  formatAuditActionLabel,
  formatAuditTarget,
  formatAuditTime
} from './dashboardLabels';

export default function AiTelemetryCard({ aiTelemetry, recentAiRuns, auditLogs, onOpenSection }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Hiệu năng Trợ lý AI (30 ngày)</h2>
          <span style={{ ...monoStyle, fontWeight: '600', color: aiTelemetry?.totalRuns > 0 ? '#15803D' : '#475569' }}>
            {aiTelemetry?.totalRuns > 0 ? 'Đang ghi nhận' : (aiTelemetry?.connected ? 'Sẵn sàng' : 'Chưa kết nối')}
          </span>
        </div>
        {aiTelemetry && (aiTelemetry.connected || aiTelemetry.totalRuns > 0) ? (
          <div style={{ padding: '14px 18px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', marginBottom: (aiTelemetry.byTaskType.length || recentAiRuns.length) ? '14px' : 0 }}>
              <div>
                <div style={{ fontSize: '12px', color: '#475569' }}>Lượt chạy</div>
                <div style={{ ...monoStyle, fontSize: '20px', fontWeight: '700', color: '#0D3B6E', marginTop: '2px' }}>
                  {formatNumber(aiTelemetry.totalRuns)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#475569' }}>Tỉ lệ thành công</div>
                <div style={{ ...monoStyle, fontSize: '20px', fontWeight: '700', color: aiTelemetry.totalRuns > 0 ? '#15803D' : '#475569', marginTop: '2px' }}>
                  {aiTelemetry.totalRuns > 0 && aiTelemetry.successRate !== null ? `${aiTelemetry.successRate}%` : '0%'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#475569' }}>Độ trễ TB</div>
                <div style={{ ...monoStyle, fontSize: '20px', fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                  {formatNumber(aiTelemetry.avgLatencyMs)}ms
                </div>
              </div>
            </div>

            {aiTelemetry.byTaskType.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '10px', borderTop: '1px solid #EDF2F7', marginBottom: recentAiRuns.length ? '10px' : 0 }}>
                {aiTelemetry.byTaskType.slice(0, 5).map((item) => {
                  const key = String(item.taskType || '').trim();
                  const label = formatTaskTypeLabel(key);
                  return (
                    <span
                      key={key}
                      style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', color: '#182230', fontSize: '12px', padding: '3px 8px', borderRadius: '4px', fontVariantNumeric: 'tabular-nums' }}
                    >
                      {label}: <strong style={{ color: '#0D3B6E', fontWeight: '600' }}>{formatNumber(item.runs)}</strong>
                    </span>
                  );
                })}
              </div>
            )}

            {recentAiRuns.slice(0, 3).map((r, i) => (
              <div key={r.RunId || i} style={{ fontSize: '12px', color: '#475569', padding: '7px 0', borderTop: '1px solid #EDF2F7', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span>{formatTaskTypeLabel(r.TaskType)} ({formatProviderLabel(r.Provider)})</span>
                <span style={{ ...monoStyle, color: r.Status === 'success' ? '#15803D' : '#B91C1C', fontWeight: '600' }}>
                  {r.LatencyMs ? `${formatNumber(r.LatencyMs)}ms` : formatAiStatusLabel(r.Status)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: '18px', fontSize: '12.5px', color: '#475569', lineHeight: 1.55 }}>
            Chưa có phiên đo hiệu năng trợ lý AI. Chạy tác vụ biên tập AI để theo dõi lượt chạy, tỉ lệ thành công và độ trễ.
          </div>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Nhật ký tác nghiệp gần đây</h2>
          <button
            type="button"
            onClick={() => onOpenSection('audits')}
            style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
          >
            Chi tiết →
          </button>
        </div>
        {auditLogs.length === 0 ? (
          <div style={{ padding: '18px', fontSize: '12.5px', color: '#475569' }}>
            Chưa ghi nhận thao tác quản trị nào trong phiên này.
          </div>
        ) : (
          <div>
            {auditLogs.slice(0, 4).map((log, i) => {
              const rawAction = String(log.action || log.Action || '').trim();
              const actionLabel = formatAuditActionLabel(rawAction);
              const targetLabel = formatAuditTarget(log.target);
              const actor = log.user_name || log.actorName || log.ActorName || 'Hệ thống';
              const timestamp = log.created_at || log.createdAt || log.CreatedAt;
              return (
                <div key={log.id || i} style={{ padding: '10px 18px', borderBottom: '1px solid #EDF2F7', fontSize: '12.5px', color: '#182230' }}>
                  <div style={{ fontWeight: '600' }}>
                    {actionLabel}
                    {targetLabel ? `: ${targetLabel}` : ''}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                    {actor} · <span style={monoStyle}>{formatAuditTime(timestamp)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
