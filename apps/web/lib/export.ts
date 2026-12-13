// CSV export of a report, built in the browser (GS-22). Pure, so it is tested without a DOM.
import type { Report } from '@glimstack/engine';

/** Quoted cell. Values starting with = + - @ get a leading ' so spreadsheets don't run a page's formula. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;

/** One `section,field,value` row per leaf value, e.g. `A,data.0.name,WordPress`. */
export function toCsv(report: Report): string {
  const rows = [['section', 'field', 'value']];
  const walk = (section: string, path: string, v: unknown) => {
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) walk(section, path ? `${path}.${k}` : k, x);
    } else rows.push([section, path, String(v ?? '')]);
  };
  const { sections, ...meta } = report;
  walk('report', '', meta);
  for (const [id, s] of Object.entries(sections)) walk(id, '', s);
  return `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
