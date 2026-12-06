import { useEffect, useState } from 'react';
import { getCommissionsReport } from '../../api/reports.api';
import { presetRange } from '../../utils/reportFormat';
import { FETCHERS, GROUPS, PRESETS, VIEWS } from './ReportViews.jsx';

// Pantalla de reportes: solapas, período y la vista elegida.
// scope 'products' (Reportes, ventas de productos) o 'tables' (Mesas → Reportes, ventas de las mesas).
export default function ReportPanel({ tabs, scope = 'products' }) {
  const initial = presetRange('thisMonth');
  const [tab, setTab] = useState('summary');
  const [preset, setPreset] = useState('thisMonth');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [groupBy, setGroupBy] = useState('day');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // La solapa Comisiones aparece solo si algún usuario tiene comisión (o hubo comisiones este mes)
  const [commissionsEnabled, setCommissionsEnabled] = useState(false);

  useEffect(() => {
    if (scope === 'tables') return;
    getCommissionsReport(presetRange('thisMonth'))
      .then((res) => setCommissionsEnabled(Boolean(res.data.enabled)))
      .catch(() => setCommissionsEnabled(false));
  }, [scope]);

  useEffect(() => {
    if (!from || !to) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);
    FETCHERS[tab]({ from, to, groupBy, ...(scope === 'tables' ? { scope } : {}) })
      .then((res) => {
        if (active) setResult({ tab, data: res.data });
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'No se pudo cargar el reporte.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, from, to, groupBy, scope]);

  const choosePreset = (key) => {
    const range = presetRange(key);
    setPreset(key);
    setFrom(range.from);
    setTo(range.to);
  };

  const View = VIEWS[tab];
  const data = result && result.tab === tab ? result.data : null;

  return (
    <div className="report-panel">
      <div className="report-tabs" role="tablist">
        {tabs
          .filter(([key]) => key !== 'commissions' || commissionsEnabled)
          .map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? 'active' : ''}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
      </div>

      <div className="report-filters">
        <div className="report-presets">
          {PRESETS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={preset === key ? 'active' : ''}
              onClick={() => choosePreset(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          Desde
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => {
              setPreset('');
              setFrom(e.target.value);
            }}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => {
              setPreset('');
              setTo(e.target.value);
            }}
          />
        </label>
        {tab === 'summary' && (
          <label>
            Agrupar
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
              {GROUPS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {loading && <p className="report-note">Cargando…</p>}
      {error && <p className="report-error">{error}</p>}
      {data && !loading && <View data={data} range={{ from, to }} scope={scope} />}
      {data && !loading && !error && !['purchaseVat', 'vatPosition', 'expenses', 'commissions'].includes(tab) && (
        <p className="report-note">
          {scope === 'tables'
            ? 'Solo las ventas de las mesas: las de productos están en Reportes. Las mesas anuladas no se incluyen.'
            : 'Solo las ventas de productos: las de las mesas están en Mesas → Reportes. Los remitos anulados no se incluyen.'}
        </p>
      )}
    </div>
  );
}
