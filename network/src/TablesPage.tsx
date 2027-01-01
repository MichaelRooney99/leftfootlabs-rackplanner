import { useMemo } from "react";
import type { Diagram } from "./diagram";
import { download } from "./picture";
import { buildTables, toCsv, type Table } from "./tables";

export function TablesPage({ diagram }: { diagram: Diagram }) {
  const tables = useMemo(() => buildTables(diagram), [diagram]);
  return (
    <main className="page">
      <header className="page-header">
        <h2>Tables</h2>
        <p>Your network written out. Each table downloads as a CSV file, which opens in Excel or Google Sheets.</p>
      </header>
      {diagram.devices.length === 0 ? <p className="dim">Nothing here yet. Add a device on the map first.</p> : tables.map((table) => <TableSection key={table.id} table={table} />)}
    </main>
  );
}

function TableSection({ table }: { table: Table }) {
  // A column nobody has filled in yet only makes the rest harder to read. The
  // file keeps them all.
  const shown = table.columns.map((_, i) => i).filter((i) => i < 2 || table.rows.some((row) => row[i]));
  return (
    <section className="table-section" aria-labelledby={`${table.id}-title`}>
      <div className="table-top">
        <div>
          <h3 id={`${table.id}-title`}>{table.title}</h3>
          <p className="dim">{table.note}</p>
        </div>
        {table.rows.length > 0 && (
          <button type="button" aria-label={`Download ${table.title} as CSV`} onClick={() => download(new Blob([toCsv(table)], { type: "text/csv" }), `network-${table.id}.csv`)}>
            Download CSV
          </button>
        )}
      </div>
      {table.rows.length === 0 ? (
        <p className="dim">None yet.</p>
      ) : (
        // Scrolls sideways by itself on a phone, and with the keyboard.
        <div className="table-scroll" role="region" aria-labelledby={`${table.id}-title`} tabIndex={0}>
          <table>
            <thead>
              <tr>
                {shown.map((i) => (
                  <th key={i} scope="col" className={table.numeric.includes(i) ? "number" : undefined}>
                    {table.columns[i]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r}>
                  {shown.map((i) => (
                    <td key={i} className={table.numeric.includes(i) ? "number" : undefined}>
                      {row[i] || <span className="dim">–</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
