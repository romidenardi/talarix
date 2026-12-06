import { useAuth } from '../../context/AuthContext.jsx';
import ReportPanel from './ReportPanel.jsx';
import { TABS } from './ReportViews.jsx';

// Reportes de las ventas de productos. Las de las mesas están en Mesas → Reportes.
export default function Reports() {
  const { tablesEnabled } = useAuth();
  return (
    <div className="reports-page">
      <h1>Reportes</h1>
      {tablesEnabled && (
        <p className="report-note">
          Ventas de productos. Las ventas de las mesas tienen sus propios reportes en Mesas → Reportes.
        </p>
      )}
      <ReportPanel tabs={TABS} scope="products" />
    </div>
  );
}
