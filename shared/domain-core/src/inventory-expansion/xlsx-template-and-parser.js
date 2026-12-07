/**
 * ZAIKO INVENTORY EXPANSION — ZERO-DEPENDENCY OOXML (.xlsx) TEMPLATE GENERATOR
 * AND HARDENED .xlsx / .csv PARSER (Workstreams A & B, Sections 5.3 & 6)
 *
 * Security Guarantees:
 * - Rejects .xlsm / macro workbooks (vbaProject.bin)
 * - Validates ZIP magic bytes (PK\x03\x04)
 * - Blocks ZIP path traversal (../ or absolute paths)
 * - Enforces compressed (15 MB), uncompressed (50 MB), and zip-bomb ratio (<= 20x) limits
 * - Rejects externalLinks and flags formula cells (<f>) as untrusted
 * - Ignores unknown hidden sheets
 * - Preserves Turkish UTF-8 characters
 */

import zlib from 'node:zlib';
import {
  IMPORT_TEMPLATE_ID,
  IMPORT_TEMPLATE_VERSION,
  OPENING_STOCK_SCHEMA,
  PRODUCT_CATALOG_SCHEMA,
  REGISTERED_UNIT_CODES
} from './product-schema-and-validation.js';

const MAX_COMPRESSED_BYTES = 15 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 20;
const MAX_ROWS_PER_SHEET = 25_000;

function xmlEscape(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlUnescape(val) {
  return String(val ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colIndexToLetter(idx) {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function colLetterToIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) {
    n = n * 26 + (ch.charCodeAt(0) - 64);
  }
  return n - 1;
}

// CRC-32 table for ZIP generation
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Minimal spec-compliant ZIP writer using DEFLATE */
export function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const compressed = zlib.deflateRawSync(rawBuf, { level: 6 });
    const crc = crc32(rawBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

/** Hardened ZIP reader enforcing path-traversal, macro, and zip-bomb protections */
export function extractZipEntriesSafe(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    throw Object.assign(new Error('Geçersiz veya bozuk XLSX/ZIP dosyası.'), { code: 'CORRUPTED_ARCHIVE' });
  }
  if (buffer.length > MAX_COMPRESSED_BYTES) {
    throw Object.assign(new Error('Dosya boyutu 15 MB sınırını aşıyor.'), { code: 'FILE_TOO_LARGE' });
  }
  if (buffer.readUInt32LE(0) !== 0x04034b50) {
    throw Object.assign(new Error('Geçersiz dosya imzası (XLSX/ZIP magic bytes doğrulanamadı).'), { code: 'INVALID_FILE_SIGNATURE' });
  }
  if (buffer.length < 22) {
    throw Object.assign(new Error('Geçersiz veya bozuk XLSX/ZIP dosyası.'), { code: 'CORRUPTED_ARCHIVE' });
  }

  // Locate End of Central Directory (EOCD)
  let eocdPos = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos === -1) {
    throw Object.assign(new Error('Bozuk arşiv yapısı (EOCD bulunamadı).'), { code: 'CORRUPTED_ARCHIVE' });
  }

  const entryCount = buffer.readUInt16LE(eocdPos + 10);
  const cdOffset = buffer.readUInt32LE(eocdPos + 16);
  let ptr = cdOffset;
  let totalUncompressed = 0;
  const files = new Map();

  for (let i = 0; i < entryCount; i++) {
    if (ptr + 46 > buffer.length || buffer.readUInt32LE(ptr) !== 0x02014b50) {
      throw Object.assign(new Error('Bozuk arşiv merkezi dizini.'), { code: 'CORRUPTED_ARCHIVE' });
    }
    const method = buffer.readUInt16LE(ptr + 10);
    const compSize = buffer.readUInt32LE(ptr + 20);
    const uncompSize = buffer.readUInt32LE(ptr + 24);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
    const name = buffer.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    // Security Gate 1: Path traversal check
    if (name.includes('..') || name.startsWith('/') || name.startsWith('\\') || /^[A-Za-z]:/.test(name)) {
      throw Object.assign(new Error(`Güvenlik ihlali: geçersiz arşiv yolu ("${name}").`), { code: 'PATH_TRAVERSAL_BLOCKED' });
    }
    // Security Gate 2: Macro / VBA rejection
    if (/vbaProject\.bin/i.test(name) || /\.bin$/i.test(name)) {
      throw Object.assign(new Error('Makro içeren (.xlsm / VBA) çalışma kitapları desteklenmez.'), { code: 'MACRO_WORKBOOK_REJECTED' });
    }
    // Security Gate 3: External links rejection
    if (/externalLinks\//i.test(name)) {
      throw Object.assign(new Error('Harici bağlantı (externalLinks) içeren çalışma kitapları güvenlik gereği reddedilir.'), { code: 'EXTERNAL_LINK_REJECTED' });
    }
    // Security Gate 4: Zip-bomb guard
    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES || (compSize > 0 && uncompSize / compSize > MAX_COMPRESSION_RATIO && uncompSize > 512 * 1024)) {
      throw Object.assign(new Error('Sıkıştırma oranı veya açılmış boyut güvenlik sınırını aşıyor (Zip-Bomb koruması).'), { code: 'ZIP_BOMB_DETECTED' });
    }

    if (name.endsWith('/')) continue;

    const lNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compData = buffer.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) {
      data = compData;
    } else if (method === 8) {
      data = zlib.inflateRawSync(compData, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
    } else {
      throw Object.assign(new Error(`Desteklenmeyen sıkıştırma yöntemi: ${method}`), { code: 'UNSUPPORTED_COMPRESSION' });
    }
    files.set(name, data);
  }
  return files;
}

function buildWorksheetXml(rows, { freezeHeader = true, autoFilterCols = 0, dataValidations = [] } = {}) {
  const sheetViews = freezeHeader
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const rowXml = rows.map((cells, rIdx) => {
    const rNum = rIdx + 1;
    const cellXml = cells.map((val, cIdx) => {
      const ref = `${colIndexToLetter(cIdx)}${rNum}`;
      return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(val)}</t></is></c>`;
    }).join('');
    return `<row r="${rNum}">${cellXml}</row>`;
  }).join('');

  const filterXml = autoFilterCols > 0
    ? `<autoFilter ref="A1:${colIndexToLetter(autoFilterCols - 1)}1"/>`
    : '';

  const dvXml = dataValidations.length > 0
    ? `<dataValidations count="${dataValidations.length}">` +
      dataValidations.map((dv) =>
        `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${dv.sqref}">` +
        `<formula1>${xmlEscape(dv.formula)}</formula1></dataValidation>`
      ).join('') +
      `</dataValidations>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `${sheetViews}<sheetData>${rowXml}</sheetData>${filterXml}${dvXml}</worksheet>`;
}

/**
 * Workstream B (Section 6.4): Safely extract and magic-byte-validate a ZIP archive of product images.
 * Enforces path-traversal, zip-bomb, duplicate-filename, and PNG/JPEG/WEBP magic-byte verification.
 */
export function extractImageArchiveSafe(zipBuffer) {
  const filesMap = extractZipEntriesSafe(zipBuffer);
  const images = [];
  const rejected = [];
  const seenNames = new Set();
  const duplicates = [];

  for (const [entryPath, data] of filesMap.entries()) {
    if (entryPath.startsWith('__MACOSX/') || entryPath.endsWith('/')) continue;
    const baseName = entryPath.split('/').pop() || entryPath;
    if (!baseName || baseName.startsWith('.')) continue;

    const lower = baseName.toLowerCase();
    if (seenNames.has(lower)) {
      duplicates.push(baseName);
      continue;
    }
    seenNames.add(lower);

    let mimeType = null;
    if (data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
      mimeType = 'image/png';
    } else if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
      mimeType = 'image/jpeg';
    } else if (data.length >= 12 && data.subarray(0, 4).toString('ascii') === 'RIFF' && data.subarray(8, 12).toString('ascii') === 'WEBP') {
      mimeType = 'image/webp';
    }

    if (!mimeType) {
      rejected.push({ fileName: baseName, code: 'INVALID_IMAGE_SIGNATURE', messageTr: `Geçersiz görsel imzası: ${baseName}` });
      continue;
    }
    if (data.length > 10 * 1024 * 1024) {
      rejected.push({ fileName: baseName, code: 'IMAGE_TOO_LARGE', messageTr: `Görsel 10 MB sınırını aşıyor: ${baseName}` });
      continue;
    }

    images.push({ fileName: baseName, mimeType, byteSize: data.length, buffer: data });
  }

  return { images, rejected, duplicates };
}

/**
 * Workstream B (Section 6): Generate downloadable, versioned, 5-sheet Turkish .xlsx template
 * strictly derived from PRODUCT_CATALOG_SCHEMA & OPENING_STOCK_SCHEMA with OOXML dropdown validations.
 */
export function generateZaikoImportTemplateXlsx({ generatedAt = new Date().toISOString() } = {}) {
  const instructionsRows = [
    ['ZAIKO TOPLU STOK VE AÇILIŞ STOĞU ŞABLONU', ''],
    ['Şablon Kimliği', IMPORT_TEMPLATE_ID],
    ['Şablon Sürümü', IMPORT_TEMPLATE_VERSION],
    ['Oluşturulma Tarihi', generatedAt],
    ['Desteklenen Aktarım Türleri', '1) Yalnızca Stok Kartları  2) Yalnızca Açılış Stokları  3) Birleşik (Kartlar + Açılış Stokları)'],
    ['Önemli Kural 1', 'Yıldız (*) ile işaretli sütunlar zorunludur. Başlık satırını ve sayfa adlarını değiştirmeyin.'],
    ['Önemli Kural 2', 'Açılış Stokları sayfası doğrudan bakiye ezmez; her satır için değiştirilemez OPENING_BALANCE hareketi oluşturur.'],
    ['Önemli Kural 3', 'Makro (.xlsm), formül (=SUM vb.) ve harici bağlantılar güvenlik gereği reddedilir. Yalnızca düz değer girin.'],
    ['Önemli Kural 4', 'Görsel dosya adları yalnızca referanstır; ilgili görselleri sonraki adımda yükleyin. Örnek satırları silmeyi unutmayın.']
  ];

  const catalogHeaders = PRODUCT_CATALOG_SCHEMA.map((f) => f.labelTr);
  const catalogExample = PRODUCT_CATALOG_SCHEMA.map((f) => f.example);
  const catalogRows = [catalogHeaders, catalogExample];

  const openingHeaders = OPENING_STOCK_SCHEMA.map((f) => f.labelTr);
  const openingExample = OPENING_STOCK_SCHEMA.map((f) => f.example);
  const openingRows = [openingHeaders, openingExample];

  const dictionaryRows = [
    ['Sayfa', 'Alan Anahtarı', 'Sütun Başlığı', 'Zorunlu', 'Seviye', 'Veri Tipi', 'Örnek Değer'],
    ...PRODUCT_CATALOG_SCHEMA.map((f) => ['Stok Kartları', f.key, f.labelTr, f.required ? 'Evet' : 'Hayır', f.level, f.type, f.example]),
    ...OPENING_STOCK_SCHEMA.map((f) => ['Açılış Stokları', f.key, f.labelTr, f.required ? 'Evet' : 'Hayır', 'opening', f.type, f.example])
  ];

  const listsRows = [
    ['Birimler', 'Barkod Türleri', 'Aktif Değerleri'],
    ...REGISTERED_UNIT_CODES.map((u, idx) => [
      u,
      ['CODE_128', 'EAN_13', 'EAN_8', 'UPC_A', 'GTIN_14', 'INTERNAL_QR'][idx] || '',
      ['Evet', 'Hayır'][idx] || ''
    ])
  ];

  const unitRange = `'Listeler'!$A$2:$A$${REGISTERED_UNIT_CODES.length + 1}`;
  const catalogValidations = [
    { sqref: 'J2:J1000', formula: unitRange },
    { sqref: 'K2:K1000', formula: unitRange },
    { sqref: 'M2:M1000', formula: unitRange },
    { sqref: 'U2:U1000', formula: `'Listeler'!$B$2:$B$7` },
    { sqref: 'Y2:Y1000', formula: `'Listeler'!$C$2:$C$3` }
  ];
  const openingValidations = [
    { sqref: 'D2:D1000', formula: unitRange }
  ];

  const sheets = [
    { name: 'Nasıl Kullanılır', xml: buildWorksheetXml(instructionsRows, { freezeHeader: false }) },
    { name: 'Stok Kartları', xml: buildWorksheetXml(catalogRows, { freezeHeader: true, autoFilterCols: catalogHeaders.length, dataValidations: catalogValidations }) },
    { name: 'Açılış Stokları', xml: buildWorksheetXml(openingRows, { freezeHeader: true, autoFilterCols: openingHeaders.length, dataValidations: openingValidations }) },
    { name: 'Alan Sözlüğü', xml: buildWorksheetXml(dictionaryRows, { freezeHeader: true, autoFilterCols: 7 }) },
    { name: 'Listeler', xml: buildWorksheetXml(listsRows, { freezeHeader: true, autoFilterCols: 3 }) }
  ];

  const entries = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
        `</Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>` +
        sheets.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        `</sheets></workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `</Relationships>`
    },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, content: s.xml }))
  ];

  return buildZipBuffer(entries);
}

/** Parse UTF-8 CSV supporting comma or semicolon delimiters and quoted values */
export function parseCsvBufferSafe(buffer) {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { sheets: [], templateId: null, templateVersion: null, formulaCellsDetected: [] };

  const headerLine = lines[0];
  const delimiter = (headerLine.split(';').length > headerLine.split(',').length) ? ';' : ',';
  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseLine(lines[0]);
  const formulaCellsDetected = [];
  const rows = [];
  for (let r = 1; r < Math.min(lines.length, MAX_ROWS_PER_SHEET + 1); r++) {
    const vals = parseLine(lines[r]);
    const obj = {};
    headers.forEach((h, idx) => {
      const v = vals[idx] ?? '';
      if (/^[=+\-@]/.test(v) && v.startsWith('=')) {
        formulaCellsDetected.push({ sheet: 'CSV', rowNumber: r + 1, column: h, raw: v });
      }
      obj[h] = v;
    });
    rows.push({ rowNumber: r + 1, rawValues: obj });
  }

  return {
    templateId: null,
    templateVersion: null,
    formulaCellsDetected,
    hiddenSheetsSkipped: [],
    sheets: [{ name: 'CSV', headers, rowCount: rows.length, rows }]
  };
}

/** Parse hardened OOXML .xlsx buffer (sharedStrings + inlineStr + formula detection + hidden sheet filtering) */
export function parseXlsxBufferSafe(buffer) {
  const files = extractZipEntriesSafe(buffer);
  const workbookXml = files.get('xl/workbook.xml')?.toString('utf8');
  const relsXml = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8');
  if (!workbookXml || !relsXml) {
    throw Object.assign(new Error('Geçersiz XLSX yapısı: workbook.xml eksik.'), { code: 'INVALID_XLSX_STRUCTURE' });
  }

  // Parse shared strings if present
  const sharedStrings = [];
  const ssXml = files.get('xl/sharedStrings.xml')?.toString('utf8');
  if (ssXml) {
    const siMatches = ssXml.match(/<si>[\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const tMatches = [...si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => xmlUnescape(m[1]));
      sharedStrings.push(tMatches.join(''));
    }
  }

  // Parse rels rId -> Target
  const relMap = new Map();
  for (const m of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    relMap.set(m[1], m[2].replace(/^\/+/, ''));
  }

  const sheets = [];
  const hiddenSheetsSkipped = [];
  const formulaCellsDetected = [];
  let templateId = null;
  let templateVersion = null;

  for (const m of workbookXml.matchAll(/<sheet\s+([^>]+)\/>/g)) {
    const attrs = m[1];
    const name = xmlUnescape(attrs.match(/name="([^"]+)"/)?.[1] || '');
    const rId = attrs.match(/r:id="([^"]+)"/)?.[1] || '';
    const state = attrs.match(/state="([^"]+)"/)?.[1] || 'visible';
    if (state !== 'visible') {
      hiddenSheetsSkipped.push(name);
      continue;
    }

    const target = relMap.get(rId);
    const fullTarget = target?.startsWith('xl/') ? target : `xl/${target}`;
    const sheetXml = files.get(fullTarget)?.toString('utf8');
    if (!sheetXml) continue;

    const rawMatrix = [];
    for (const rowMatch of sheetXml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const rowNum = Number(rowMatch[1]);
      if (rowNum > MAX_ROWS_PER_SHEET + 1) break;
      const cells = [];
      for (const cellMatch of rowMatch[2].matchAll(/<c\s+([^>]*)>([\s\S]*?)<\/c>/g)) {
        const cAttrs = cellMatch[1];
        const cBody = cellMatch[2];
        const ref = cAttrs.match(/r="([A-Z]+)\d+"/)?.[1] || 'A';
        const colIdx = colLetterToIndex(ref);
        const type = cAttrs.match(/t="([^"]+)"/)?.[1] || 'n';

        if (/<f[\s>]/.test(cBody)) {
          formulaCellsDetected.push({ sheet: name, rowNumber: rowNum, columnRef: `${ref}${rowNum}` });
        }

        let val = '';
        if (type === 'inlineStr') {
          val = [...cBody.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => xmlUnescape(x[1])).join('');
        } else if (type === 's') {
          const idx = Number(cBody.match(/<v>([^<]*)<\/v>/)?.[1] ?? -1);
          val = sharedStrings[idx] ?? '';
        } else {
          val = xmlUnescape(cBody.match(/<v>([^<]*)<\/v>/)?.[1] ?? '');
        }
        cells[colIdx] = val;
      }
      rawMatrix.push({ rowNumber: rowNum, cells });
    }

    if (name === 'Nasıl Kullanılır') {
      for (const r of rawMatrix) {
        if (r.cells[0] === 'Şablon Kimliği') templateId = r.cells[1] || null;
        if (r.cells[0] === 'Şablon Sürümü') templateVersion = r.cells[1] || null;
      }
    }

    const headers = (rawMatrix[0]?.cells || []).map((h) => String(h ?? '').trim());
    const dataRows = rawMatrix.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = r.cells[idx] ?? '';
      });
      return { rowNumber: r.rowNumber, rawValues: obj };
    }).filter((r) => Object.values(r.rawValues).some((v) => String(v).trim() !== ''));

    sheets.push({ name, headers, rowCount: dataRows.length, rows: dataRows });
  }

  return { templateId, templateVersion, formulaCellsDetected, hiddenSheetsSkipped, sheets };
}

export function parseImportFileBuffer(buffer, fileName = 'import.xlsx') {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.xlsm')) {
    throw Object.assign(new Error('Makrolu Excel (.xlsm) dosyaları ilk sürümde kabul edilmez; .xlsx veya .csv kullanın.'), { code: 'MACRO_WORKBOOK_REJECTED' });
  }
  if (lower.endsWith('.csv')) {
    return parseCsvBufferSafe(buffer);
  }
  if (lower.endsWith('.xlsx')) {
    return parseXlsxBufferSafe(buffer);
  }
  throw Object.assign(new Error(`Desteklenmeyen dosya uzantısı: "${fileName}". Yalnızca .xlsx ve .csv desteklenir.`), { code: 'UNSUPPORTED_FILE_EXTENSION' });
}
