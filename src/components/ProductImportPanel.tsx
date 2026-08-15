import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  History,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type StoreOption = {
  id: string;
  name: string;
};

type MarketplaceField = {
  key: string;
  label: string;
};

type PreviewRow = {
  rowIndex: number;
  titulo: string;
  preco: number | null;
  categoria: string;
  delivery_time: string;
  delivery_fee: number;
  status: 'ok' | 'error' | 'duplicate';
  message?: string;
};

type ImportJob = {
  id: string;
  file_name: string;
  user_name: string | null;
  status: string;
  total_rows: number;
  imported_count: number;
  updated_count: number;
  skipped_count: number;
  error_count: number;
  errors?: Array<{ rowIndex: number; titulo: string; message: string }>;
  progress_percent: number;
  created_at: string;
  completed_at: string | null;
};

type AnalyzeResult = {
  sessionId: string;
  fileName: string;
  format: string;
  columns: string[];
  suggestedMapping: Record<string, string>;
  marketplaceFields: MarketplaceField[];
  totalRows: number;
};

type DuplicatePolicy = 'update' | 'create' | 'skip';

type Props = {
  apiBaseUrl: string;
  stores: StoreOption[];
  styles: Record<string, React.CSSProperties>;
};

const ACCEPT =
  '.csv,.xlsx,.xls,.json,.xml,.zip,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json,text/xml,application/zip';

async function readApiJson(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text) as {
      success?: boolean;
      message?: string;
      data?: any;
    };
  } catch {
    const looksHtml = text.trimStart().startsWith('<');
    throw new Error(
      looksHtml
        ? `O servidor devolveu HTML em vez de JSON (${response.status}). Confirme que o backend está em ${response.url.includes('5173') ? 'porta 3001 (não no Vite)' : 'http://localhost:3001'} e reinicie o admin.`
        : `Resposta inválida do servidor (${response.status}).`,
    );
  }
}

export default function ProductImportPanel({ apiBaseUrl, stores, styles }: Props) {
  const [view, setView] = useState<'import' | 'history'>('import');
  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [storeId, setStoreId] = useState('');
  const [userName, setUserName] = useState('Admin');
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('update');
  const [syncMode, setSyncMode] = useState(false);
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [previewSummary, setPreviewSummary] = useState({ total: 0, ready: 0, errors: 0, duplicates: 0 });
  const [previewLoading, setPreviewLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<ImportJob | null>(null);
  const [history, setHistory] = useState<ImportJob[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const marketplaceFields = analysis?.marketplaceFields || [];

  const resetImport = () => {
    setFile(null);
    setAnalysis(null);
    setMapping({});
    setPreviewRows([]);
    setPreviewSummary({ total: 0, ready: 0, errors: 0, duplicates: 0 });
    setActiveJobId(null);
    setActiveJob(null);
  };

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/products/import/history`);
      const result = await readApiJson(response);
      if (result.success) setHistory(result.data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setHistoryLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    if (view === 'history') void fetchHistory();
  }, [view, fetchHistory]);

  useEffect(() => {
    if (!activeJobId) return;

    const poll = async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/products/import/jobs/${activeJobId}`);
        const result = await readApiJson(response);
        if (!result.success) return;
        setActiveJob(result.data);
        if (result.data.status === 'completed' || result.data.status === 'failed') {
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          void fetchHistory();
        }
      } catch (error) {
        console.error(error);
      }
    };

    void poll();
    pollRef.current = setInterval(poll, 1500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [activeJobId, apiBaseUrl, fetchHistory]);

  const analyzeFile = async (selected: File) => {
    setAnalyzing(true);
    setAnalysis(null);
    setPreviewRows([]);
    setImportError(null);
    try {
      const body = new FormData();
      body.append('file', selected);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      const response = await fetch(`${apiBaseUrl}/api/admin/products/import/analyze`, {
        method: 'POST',
        body,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao analisar arquivo.');
      }
      if (!result.data?.sessionId) {
        throw new Error('Backend desatualizado. Reinicie o servidor em gmarket-backend.');
      }
      setAnalysis(result.data);
      setMapping(result.data.suggestedMapping || {});
    } catch (error) {
      const message = error instanceof Error
        ? error.name === 'AbortError'
          ? `Tempo esgotado (60s) a contactar ${apiBaseUrl}. Confirma que estás em http://localhost:5174/ e que o backend corre na porta 3001.`
          : error.message
        : 'Erro ao analisar arquivo.';
      setImportError(message);
      setFile(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const onPickFile = (selected: File | null) => {
    resetImport();
    setFile(selected);
    if (selected) void analyzeFile(selected);
  };

  const buildPreview = async () => {
    if (!analysis?.sessionId) return;
    setPreviewLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/products/import/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: analysis.sessionId,
          mapping,
          storeId: storeId || null,
          duplicatePolicy,
        }),
      });
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha na pré-visualização.');
      }
      setPreviewRows(result.data.preview || []);
      setPreviewSummary(result.data.summary);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro na pré-visualização.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const startImport = async () => {
    if (!analysis?.sessionId) return;
    setImporting(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/products/import/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: analysis.sessionId,
          fileName: analysis.fileName,
          mapping,
          storeId: storeId || null,
          userName,
          duplicatePolicy,
          syncMode,
          overrides: previewRows.map((row) => ({
            rowIndex: row.rowIndex,
            preco: row.preco ?? '',
            delivery_time: row.delivery_time,
            delivery_fee: row.delivery_fee,
          })),
        }),
      });
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao iniciar importação.');
      }
      setActiveJobId(result.data.jobId);
      alert('Importação iniciada. Acompanhe o progresso abaixo.');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao importar.');
    } finally {
      setImporting(false);
    }
  };

  const updatePreviewRow = (
    rowIndex: number,
    patch: Partial<Pick<PreviewRow, 'preco' | 'delivery_time' | 'delivery_fee'>>,
  ) => {
    setPreviewRows((current) => current.map((row) => (
      row.rowIndex === rowIndex ? { ...row, ...patch } : row
    )));
  };

  const progressLabel = useMemo(() => {
    if (!activeJob) return '';
    if (activeJob.status === 'completed') {
      return `Concluída · ${activeJob.imported_count} novos · ${activeJob.updated_count} atualizados · ${activeJob.error_count} erros`;
    }
    if (activeJob.status === 'processing') {
      return `A processar... ${activeJob.progress_percent}%`;
    }
    return activeJob.status;
  }, [activeJob]);

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Importação de Produtos</h1>
          <p style={styles.headerSubtitle}>
            Carregue catálogos CSV, Excel, JSON, XML ou ZIP e transfira milhares de produtos rapidamente
          </p>
          <p style={{ ...styles.headerSubtitle, fontSize: 12, color: '#0284c7', marginTop: 4 }}>
            API: {apiBaseUrl}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            style={styles.refreshButton}
            onClick={() => setView(view === 'import' ? 'history' : 'import')}
          >
            {view === 'import' ? <History size={16} /> : <Upload size={16} />}
            {view === 'import' ? 'Histórico' : 'Nova importação'}
          </button>
          {view === 'history' ? (
            <button type="button" style={styles.refreshButton} onClick={() => void fetchHistory()} disabled={historyLoading}>
              <RefreshCw size={16} /> {historyLoading ? 'A carregar...' : 'Atualizar'}
            </button>
          ) : null}
        </div>
      </header>

      {view === 'history' ? (
        <div style={styles.chartBox}>
          <h4 style={styles.chartTitle}>Histórico de Importações</h4>
          <table style={styles.adminTable}>
            <thead>
              <tr style={styles.tableThRow}>
                <th style={styles.tableTh}>Arquivo</th>
                <th style={styles.tableTh}>Data</th>
                <th style={styles.tableTh}>Importados</th>
                <th style={styles.tableTh}>Atualizados</th>
                <th style={styles.tableTh}>Erros</th>
                <th style={styles.tableTh}>Responsável</th>
                <th style={styles.tableTh}>Status</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id} style={styles.tableTdRow}>
                  <td style={{ ...styles.tableTd, fontWeight: 700 }}>{item.file_name}</td>
                  <td style={styles.tableTd}>{new Date(item.created_at).toLocaleString('pt-PT')}</td>
                  <td style={styles.tableTd}>{item.imported_count}</td>
                  <td style={styles.tableTd}>{item.updated_count}</td>
                  <td style={{ ...styles.tableTd, color: item.error_count ? '#C62828' : '#2E7D32' }}>
                    {item.error_count}
                  </td>
                  <td style={styles.tableTd}>{item.user_name || '—'}</td>
                  <td style={styles.tableTd}>
                    <span style={{
                      ...styles.typeBadge,
                      backgroundColor: item.status === 'completed' ? '#E8F5E9' : '#FFF3E0',
                      color: item.status === 'completed' ? '#2E7D32' : '#E65100',
                    }}>
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
              {!history.length ? (
                <tr>
                  <td colSpan={7} style={{ ...styles.tableTd, textAlign: 'center', color: '#94a3b8' }}>
                    Nenhuma importação registada ainda.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div style={styles.propertyForm}>
            <h3 style={styles.formSectionTitle}>
              <FileUp size={18} /> 1. Enviar arquivo
            </h3>
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Arquivo de produtos</label>
                <label style={styles.filePicker}>
                  {file ? file.name : 'Escolher CSV, XLSX, JSON, XML ou ZIP'}
                  <input
                    type="file"
                    accept={ACCEPT}
                    hidden
                    onChange={(e) => onPickFile(e.target.files?.[0] || null)}
                  />
                </label>
                <span style={styles.fileHint}>
                  Compatível com exportações Listly, Shopify, WooCommerce, Mercado Livre, AliExpress e lojas próprias.
                </span>
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Loja / vendedor</label>
                <select style={styles.formInput} value={storeId} onChange={(e) => setStoreId(e.target.value)}>
                  <option value="">GMarket Oficial (padrão)</option>
                  {stores.map((store) => (
                    <option key={store.id} value={store.id}>{store.name}</option>
                  ))}
                </select>
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Responsável</label>
                <input
                  style={styles.formInput}
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Nome do utilizador"
                />
              </div>
            </div>

            {analyzing ? (
              <p style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0369a1', fontWeight: 600 }}>
                <Loader2 size={16} className="spin" /> A analisar colunas...
              </p>
            ) : null}

            {importError ? (
              <div
                role="alert"
                style={{
                  marginTop: 12,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: '#fef2f2',
                  color: '#b91c1c',
                  border: '1px solid #fecaca',
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                {importError}
              </div>
            ) : null}

            {analysis ? (
              <p style={{ color: '#059669', fontWeight: 700 }}>
                {analysis.totalRows} produtos encontrados · formato {analysis.format.toUpperCase()}
              </p>
            ) : null}
          </div>

          {analysis ? (
            <div style={styles.propertyForm}>
              <h3 style={styles.formSectionTitle}>2. Mapeamento de colunas</h3>
              <table style={styles.adminTable}>
                <thead>
                  <tr style={styles.tableThRow}>
                    <th style={styles.tableTh}>Campo da Marketplace</th>
                    <th style={styles.tableTh}>Campo do arquivo</th>
                  </tr>
                </thead>
                <tbody>
                  {marketplaceFields.map((field) => (
                    <tr key={field.key} style={styles.tableTdRow}>
                      <td style={styles.tableTd}>{field.label}</td>
                      <td style={styles.tableTd}>
                        <select
                          style={styles.formInput}
                          value={mapping[field.key] || ''}
                          onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        >
                          <option value="">— ignorar —</option>
                          {analysis.columns.map((column) => (
                            <option key={column} value={column}>{column}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ ...styles.formGrid, marginTop: 16 }}>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Duplicados encontrados</label>
                  <select
                    style={styles.formInput}
                    value={duplicatePolicy}
                    onChange={(e) => setDuplicatePolicy(e.target.value as DuplicatePolicy)}
                  >
                    <option value="update">Atualizar produto existente</option>
                    <option value="create">Criar novo produto</option>
                    <option value="skip">Ignorar</option>
                  </select>
                </div>
                <div style={{ ...styles.inputGroup, gridColumn: 'span 2' }}>
                  <label style={{ ...styles.formLabel, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={syncMode}
                      onChange={(e) => setSyncMode(e.target.checked)}
                    />
                    Sincronizar arquivo (atualizar preços/estoque e desativar indisponíveis)
                  </label>
                </div>
              </div>

              <button
                type="button"
                style={{ ...styles.submitFormBtn, marginTop: 12, opacity: previewLoading ? 0.7 : 1 }}
                disabled={previewLoading}
                onClick={() => void buildPreview()}
              >
                {previewLoading ? 'A gerar pré-visualização...' : 'Gerar pré-visualização'}
              </button>
            </div>
          ) : null}

          {previewRows.length ? (
            <div style={styles.chartBox}>
              <h4 style={styles.chartTitle}>3. Pré-visualização</h4>
              <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
                <SummaryPill label="Encontrados" value={previewSummary.total} />
                <SummaryPill label="Prontos" value={previewSummary.ready} tone="ok" />
                <SummaryPill label="Com erro" value={previewSummary.errors} tone="error" />
                <SummaryPill label="Duplicados" value={previewSummary.duplicates} tone="warn" />
              </div>

              <table style={styles.adminTable}>
                <thead>
                  <tr style={styles.tableThRow}>
                    <th style={styles.tableTh}>Produto</th>
                    <th style={styles.tableTh}>Preço</th>
                    <th style={styles.tableTh}>Categoria</th>
                    <th style={styles.tableTh}>Prazo/data de entrega</th>
                    <th style={styles.tableTh}>Taxa de entrega</th>
                    <th style={styles.tableTh}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.slice(0, 100).map((row) => (
                    <tr key={row.rowIndex} style={styles.tableTdRow}>
                      <td style={{ ...styles.tableTd, fontWeight: 700 }}>{row.titulo || `Linha ${row.rowIndex + 1}`}</td>
                      <td style={styles.tableTd}>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.preco ?? ''}
                          onChange={(event) => updatePreviewRow(row.rowIndex, {
                            preco: event.target.value === '' ? null : Number(event.target.value),
                          })}
                          style={{ ...styles.formInput, minWidth: 110 }}
                          aria-label={`Preço de ${row.titulo}`}
                        />
                      </td>
                      <td style={styles.tableTd}>{row.categoria}</td>
                      <td style={styles.tableTd}>
                        <input
                          type="text"
                          value={row.delivery_time}
                          placeholder="Ex: 30 min ou 12/08/2026"
                          onChange={(event) => updatePreviewRow(row.rowIndex, {
                            delivery_time: event.target.value,
                          })}
                          style={{ ...styles.formInput, minWidth: 180 }}
                          aria-label={`Prazo de entrega de ${row.titulo}`}
                        />
                      </td>
                      <td style={styles.tableTd}>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.delivery_fee}
                          onChange={(event) => updatePreviewRow(row.rowIndex, {
                            delivery_fee: Math.max(0, Number(event.target.value) || 0),
                          })}
                          style={{ ...styles.formInput, minWidth: 120 }}
                          aria-label={`Taxa de entrega de ${row.titulo}`}
                        />
                      </td>
                      <td style={styles.tableTd}>
                        <StatusBadge row={row} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {previewRows.length > 100 ? (
                <p style={{ color: '#94a3b8', fontSize: 12, marginTop: 8 }}>
                  Mostrando 100 de {previewRows.length} linhas.
                </p>
              ) : null}

              <button
                type="button"
                style={{ ...styles.submitFormBtn, marginTop: 16, opacity: importing ? 0.7 : 1 }}
                disabled={importing || previewSummary.ready === 0}
                onClick={() => void startImport()}
              >
                {importing ? 'A iniciar importação...' : 'Importar produtos'}
              </button>
            </div>
          ) : null}

          {activeJob ? (
            <div style={styles.chartBox}>
              <h4 style={styles.chartTitle}>Progresso da importação</h4>
              <p style={{ fontWeight: 700, marginBottom: 10 }}>{progressLabel}</p>
              <div style={{
                height: 10,
                borderRadius: 999,
                background: '#e2e8f0',
                overflow: 'hidden',
              }}>
                <div style={{
                  width: `${activeJob.progress_percent}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #0284c7, #0c4a6e)',
                  transition: 'width 0.3s ease',
                }} />
              </div>
              {activeJob.errors?.length ? (
                <div
                  role="alert"
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: '#fef2f2',
                    color: '#b91c1c',
                    border: '1px solid #fecaca',
                  }}
                >
                  <strong>Erros encontrados:</strong>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
                    {activeJob.errors.slice(0, 20).map((error, index) => (
                      <li key={`${error.rowIndex}-${index}`}>
                        Linha {error.rowIndex + 1}: {error.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function SummaryPill({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'ok' | 'error' | 'warn';
}) {
  const colors = {
    neutral: { bg: '#f1f5f9', color: '#334155' },
    ok: { bg: '#ecfdf5', color: '#059669' },
    error: { bg: '#fef2f2', color: '#dc2626' },
    warn: { bg: '#fffbeb', color: '#d97706' },
  }[tone];

  return (
    <div style={{
      background: colors.bg,
      color: colors.color,
      borderRadius: 12,
      padding: '10px 14px',
      minWidth: 120,
    }}>
      <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div>
    </div>
  );
}

function StatusBadge({ row }: { row: PreviewRow }) {
  if (row.status === 'ok') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#059669', fontWeight: 700 }}>
        <CheckCircle2 size={14} /> OK
      </span>
    );
  }
  if (row.status === 'duplicate') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#d97706', fontWeight: 700 }}>
        <RefreshCw size={14} /> Duplicado
      </span>
    );
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#dc2626', fontWeight: 700 }}>
      <AlertCircle size={14} /> {row.message || 'Erro'}
    </span>
  );
}
