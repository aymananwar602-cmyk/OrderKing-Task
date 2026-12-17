import PDFDocument from 'pdfkit';
import { formatInZone, RESULT_LABELS, type Proof, type ProofRow } from './proof.service.js';

const INK = '#2A1408';
const MUTED = '#75574A';
const LINE = '#EBDACC';
const BRAND = '#C2410C';
const RESULT_COLORS: Record<ProofRow['result'], string> = {
  on_time: '#1F6B3A',
  late: '#7A5200',
  extra: '#75574A',
  missed: '#96132B',
  overdue: '#96132B',
};

const MARGIN = 40;
const ROW_HEIGHT = 22;

const COLUMNS: { title: string; width: number; value: (row: ProofRow, timezone: string) => string }[] = [
  { title: 'Scanned', width: 92, value: (row, tz) => (row.scanId ? formatInZone(row.at, tz) : `${row.date}  no scan`) },
  { title: 'Room', width: 108, value: (row) => row.room },
  { title: 'Floor', width: 34, value: (row) => String(row.floor) },
  { title: 'Staff', width: 104, value: (row) => row.staff },
  { title: 'Result', width: 52, value: (row) => RESULT_LABELS[row.result] },
  {
    title: 'Checklist',
    width: 54,
    value: (row) =>
      row.checklist.length ? `${row.checklist.filter((item) => item.done).length} of ${row.checklist.length}` : '-',
  },
  { title: 'Photo', width: 36, value: (row) => (row.hasPhoto ? 'Yes' : '-') },
  { title: 'Synced', width: 92, value: (row, tz) => (row.syncedAt ? formatInZone(row.syncedAt, tz) : '-') },
  { title: 'Audit entry', width: 190, value: (row) => (row.auditId ? `#${row.auditId}  ${row.auditHash?.slice(0, 24)}` : '-') },
];

export async function proofToPdf(proof: Proof): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: MARGIN,
    bufferPages: true,
    info: { Title: 'Proof of cleaning' },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve, reject) => doc.on('end', resolve).on('error', reject));

  const right = doc.page.width - MARGIN;
  const bottom = doc.page.height - MARGIN - 24;
  const { filter, chain, rows, timezone } = proof;

  doc.font('Helvetica-Bold').fontSize(22).fillColor(INK).text('Proof of cleaning', MARGIN, MARGIN);
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor(MUTED)
    .text(`${proof.roomName ?? 'All rooms'}${proof.staffName ? `, cleaned by ${proof.staffName}` : ''}`)
    .text(`${filter.from} to ${filter.to}, times in ${timezone}`);

  const count = (...results: ProofRow['result'][]) => rows.filter((row) => results.includes(row.result)).length;
  doc
    .moveDown(0.8)
    .fontSize(11)
    .fillColor(INK)
    .text(
      `${count('on_time', 'late', 'extra')} cleanings confirmed by QR scan: ${count('on_time')} on time, ` +
        `${count('late')} late, ${count('extra')} extra. ${count('missed', 'overdue')} planned cleanings not done.`,
    )
    .fillColor(chain.valid ? RESULT_COLORS.on_time : RESULT_COLORS.missed)
    .text(
      chain.valid
        ? `Audit log verified: all ${chain.checked} entries are intact.`
        : `Audit log check failed${chain.broken_at ? ` at entry #${chain.broken_at}` : ''}: ${chain.problem}.`,
    );

  let y = doc.y + 14;

  const drawHeader = () => {
    let x = MARGIN;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MUTED);
    for (const column of COLUMNS) {
      doc.text(column.title, x, y, { width: column.width - 8, lineBreak: false });
      x += column.width;
    }
    y += 14;
    doc.moveTo(MARGIN, y).lineTo(right, y).lineWidth(1).strokeColor(BRAND).stroke();
    y += 7;
  };

  drawHeader();
  for (const row of rows) {
    if (y + ROW_HEIGHT > bottom) {
      doc.addPage();
      y = MARGIN;
      drawHeader();
    }
    let x = MARGIN;
    for (const column of COLUMNS) {
      const isResult = column.title === 'Result';
      doc
        .font(isResult ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(9)
        .fillColor(isResult ? RESULT_COLORS[row.result] : INK)
        .text(column.value(row, timezone), x, y, { width: column.width - 8, height: 11, ellipsis: true, lineBreak: false });
      x += column.width;
    }
    doc.moveTo(MARGIN, y + 15).lineTo(right, y + 15).lineWidth(0.5).strokeColor(LINE).stroke();
    y += ROW_HEIGHT;
  }
  if (rows.length === 0) {
    doc.font('Helvetica').fontSize(11).fillColor(MUTED).text('No cleanings were planned or scanned in this period.', MARGIN, y);
  }

  const pages = doc.bufferedPageRange().count;
  const created = `Created ${formatInZone(new Date().toISOString(), timezone)}`;
  for (let page = 0; page < pages; page++) {
    doc.switchToPage(page);
    const footerY = doc.page.height - MARGIN - 8;
    doc.page.margins.bottom = 0; // writing in the margin would otherwise add a page
    doc.font('Helvetica').fontSize(8).fillColor(MUTED);
    doc.text(`${created}. Last audit hash ${chain.head}`, MARGIN, footerY, { lineBreak: false });
    doc.text(`Page ${page + 1} of ${pages}`, right - 100, footerY, { width: 100, align: 'right', lineBreak: false });
  }

  doc.end();
  await finished;
  return Buffer.concat(chunks);
}
