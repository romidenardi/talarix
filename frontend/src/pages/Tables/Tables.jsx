import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import TablesFloor from './TablesFloor.jsx';
import Kitchen from './Kitchen.jsx';
import ReportPanel from '../Reports/ReportPanel.jsx';
import { TABLE_TABS } from '../Reports/ReportViews.jsx';
import TablesSettings from './TablesSettings.jsx';
import MenuSettings from './MenuSettings.jsx';

// Mesas y comandas (módulo opcional que activa el superadmin): el salón (abrir mesas, mandar comandas, cobrar), la pantalla de la cocina,
// el menú (platos y adicionales), los reportes de las mesas y la configuración de las mesas.
export default function Tables() {
  const { role, tablesEnabled } = useAuth();
  const isManager = role === 'admin' || role === 'editor';
  // /mesas?tab=reports abre directo en esa solapa (el enlace del Inicio)
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => searchParams.get('tab') || 'floor');

  // El módulo lo activa Talarix (superadmin) para cada comercio
  if (!tablesEnabled) {
    return (
      <div className="tables-page">
        <h1>Mesas</h1>
        <div className="tables-activate">
          <p>El módulo de mesas y comandas no está activo para este comercio.</p>
          <p className="report-note">
            Sirve para restaurantes, bares y cafés: mesas del salón, comandas a la cocina, cuenta dividida y propinas.
            Si te interesa, escribinos a hola@talarix.com.ar.
          </p>
        </div>
      </div>
    );
  }

  const tabs = [
    ['floor', 'Salón'],
    ['kitchen', 'Cocina'],
    ...(isManager
      ? [
          ['menu', 'Menú'],
          ['reports', 'Reportes'],
          ['settings', 'Configurar'],
        ]
      : []),
  ];
  // Una solapa que no existe o que este rol no ve (por ejemplo, desde un enlace) abre el salón
  const current = tabs.some(([key]) => key === tab) ? tab : 'floor';

  return (
    <div className="tables-page">
      <h1>Mesas</h1>
      <div className="report-tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={current === key}
            className={current === key ? 'active' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {current === 'floor' && <TablesFloor />}
      {current === 'kitchen' && <Kitchen />}
      {current === 'menu' && isManager && <MenuSettings />}
      {current === 'reports' && isManager && <ReportPanel tabs={TABLE_TABS} scope="tables" />}
      {current === 'settings' && isManager && <TablesSettings />}
    </div>
  );
}
