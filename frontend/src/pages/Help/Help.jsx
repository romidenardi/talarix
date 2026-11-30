import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import SearchInput from '../../components/common/SearchInput.jsx';
import { HELP_SECTIONS, SUPPORT_EMAIL } from './helpContent.js';
import { visibleHelp } from '../../utils/help.js';
import './Help.css';

// Los emails de las respuestas se muestran como enlaces
const EMAIL = /([\w.+-]+@[\w-]+\.[\w.]+[a-z])/i;
const withLinks = (text) =>
  text.split(EMAIL).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={`mailto:${part}`}>
        {part}
      </a>
    ) : (
      part
    ),
  );

const HelpTable = ({ table }) => (
  <div className="table-wrapper">
    <table className="help-table">
      <thead>
        <tr>
          {table.head.map((cell) => (
            <th key={cell}>{cell}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Help = () => {
  const { role, tablesEnabled, isDemo } = useAuth();
  const location = useLocation();
  const [search, setSearch] = useState('');
  // Preguntas abiertas a mano; con una búsqueda se abren todas las que coinciden
  const [open, setOpen] = useState(() => new Set());

  const sections = useMemo(
    () => visibleHelp(HELP_SECTIONS, { role, tablesEnabled, isDemo, query: search }),
    [role, tablesEnabled, isDemo, search],
  );
  const searching = search.trim() !== '';

  // Un enlace a /ayuda#pregunta abre esa pregunta y la muestra
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    setOpen((prev) => new Set(prev).add(id));
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
  }, [location.hash]);

  const toggle = (id, isOpen) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="help-page">
      <h1>Ayuda</h1>
      <p className="report-note">
        Respuestas a las consultas más comunes. Ves las preguntas de lo que puede usar tu usuario.
      </p>

      <SearchInput
        id="help-search"
        label="Buscar en la ayuda"
        placeholder="Buscá por palabra: stock, cuotas, contraseña..."
        value={search}
        onChange={setSearch}
      />

      {!searching && sections.length > 1 && (
        <nav className="help-index" aria-label="Temas">
          {sections.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              {section.title}
            </a>
          ))}
        </nav>
      )}

      {sections.length === 0 && (
        <p className="help-empty">
          No encontramos preguntas con esas palabras. Probá con otras o escribinos a {withLinks(SUPPORT_EMAIL)}.
        </p>
      )}

      {sections.map((section) => (
        <section key={section.id} id={section.id} className="help-section">
          <h2>{section.title}</h2>
          {section.items.map((item) => (
            <details
              key={item.id}
              id={item.id}
              className="help-item"
              open={searching || open.has(item.id)}
              onToggle={(event) => !searching && toggle(item.id, event.currentTarget.open)}
            >
              <summary>{item.q}</summary>
              <div className="help-answer">
                {item.a && <p>{withLinks(item.a)}</p>}
                {item.table && <HelpTable table={item.table} />}
              </div>
            </details>
          ))}
        </section>
      ))}

      <div className="help-contact">
        <strong>¿No encontraste lo que buscabas?</strong> Escribinos a {withLinks(SUPPORT_EMAIL)} contándonos qué
        estabas haciendo y, si podés, con una captura de pantalla.
      </div>
    </div>
  );
};

export default Help;
