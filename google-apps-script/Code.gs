/**
 * Project Daddy — Google Sheets Sync Backend (Google Apps Script)
 *
 * SETUP:
 * 1. Open your Google Sheet → Extensions → Apps Script
 * 2. Delete the default code and paste this entire file
 * 3. Change SYNC_TOKEN below to your own private family passcode
 * 4. Click Deploy → New deployment → Type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL (ends in /exec) and paste it into Project Daddy → Settings
 *
 * Note: The SYNC_TOKEN protects your Sheet so only family phones with the passcode can read/write.
 */

const SYNC_TOKEN = 'CHANGE_THIS_TO_YOUR_FAMILY_PASSCODE';

const TABLE_SCHEMAS = {
  Vitals: [
    'id', 'recorded_at', 'bp_systolic', 'bp_diastolic', 'pulse',
    'sugar_level', 'sugar_context', 'spo2', 'weight_kg', 'notes',
    'logged_by', 'updated_at', 'is_deleted'
  ],
  Bills: [
    'id', 'bill_date', 'paid_by', 'category', 'purpose',
    'amount_inr', 'attachment_url', 'logged_by', 'updated_at', 'is_deleted'
  ],
  Incidents: [
    'id', 'occurred_at', 'type', 'title', 'details',
    'follow_up_date', 'attachment_url', 'logged_by', 'updated_at', 'is_deleted'
  ],
  Medicines: [
    'id', 'name', 'strength', 'form', 'unit_label', 'pack_size',
    'dose_per_intake', 'frequency_type', 'times_per_day', 'timing_note',
    'low_stock_days', 'stock_on_hand', 'stock_anchor_date', 'active',
    'notes', 'logged_by', 'updated_at', 'is_deleted'
  ],
  Medicine_Orders: [
    'id', 'medicine_id', 'medicine_name', 'order_date', 'quantity_added',
    'cost_inr', 'paid_by', 'bill_id', 'notes', 'logged_by', 'updated_at', 'is_deleted'
  ],
  Settings: [
    'key', 'value', 'updated_at'
  ]
};

function doGet() {
  return jsonOut({
    ok: true,
    service: 'Project Daddy Sync API',
    status: 'ready'
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    // Wait up to 15s so simultaneous writes from two family phones never collide
    lock.waitLock(15000);

    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    if (!payload.token || String(payload.token) !== String(SYNC_TOKEN)) {
      return jsonOut({ ok: false, error: 'Invalid family passcode.' });
    }

    if (SYNC_TOKEN === 'CHANGE_THIS_TO_YOUR_FAMILY_PASSCODE') {
      return jsonOut({ ok: false, error: 'Please change SYNC_TOKEN in Code.gs before deploying.' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureAllSheets_(ss);

    if (payload.action === 'ping') {
      return jsonOut({
        ok: true,
        serverTime: new Date().toISOString(),
        sheetName: ss.getName()
      });
    }

    if (payload.action === 'sync') {
      const changes = payload.changes || {};
      const tableNames = Object.keys(TABLE_SCHEMAS);

      // 1. Apply incoming local changes using last-write-wins by updated_at
      tableNames.forEach(function(name) {
        const incoming = Array.isArray(changes[name]) ? changes[name] : [];
        if (incoming.length > 0) {
          upsertRows_(ss.getSheetByName(name), TABLE_SCHEMAS[name], incoming, name === 'Settings' ? 'key' : 'id');
        }
      });

      // 2. Return full merged state so every family phone stays in sync
      const data = {};
      tableNames.forEach(function(name) {
        data[name] = readSheetObjects_(ss.getSheetByName(name), TABLE_SCHEMAS[name]);
      });

      return jsonOut({
        ok: true,
        serverTime: new Date().toISOString(),
        data: data
      });
    }

    return jsonOut({ ok: false, error: 'Unknown action: ' + payload.action });
  } catch (err) {
    return jsonOut({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function ensureAllSheets_(ss) {
  Object.keys(TABLE_SCHEMAS).forEach(function(name) {
    const headers = TABLE_SCHEMAS[name];
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#E6F2EF')
        .setFontColor('#0E564C');
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  });
}

function readSheetObjects_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter(function(row) { return row[0] !== '' && row[0] !== null; })
    .map(function(row) {
      const obj = {};
      headers.forEach(function(h, idx) {
        const val = row[idx];
        obj[h] = (val instanceof Date) ? val.toISOString() : val;
      });
      return obj;
    });
}

function upsertRows_(sheet, headers, incomingObjects, keyField) {
  const keyIdx = headers.indexOf(keyField);
  const updatedIdx = headers.indexOf('updated_at');
  const lastRow = sheet.getLastRow();

  const existingMap = {};
  let rows = [];
  if (lastRow > 1) {
    rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    rows.forEach(function(r, i) {
      const k = String(r[keyIdx] || '');
      if (k) existingMap[k] = i;
    });
  }

  const toAppend = [];

  incomingObjects.forEach(function(obj) {
    const key = String(obj[keyField] || '');
    if (!key) return;
    const rowArr = headers.map(function(h) {
      const v = obj[h];
      if (v === null || v === undefined) return '';
      if (typeof v === 'boolean') return v;
      return v;
    });

    if (existingMap.hasOwnProperty(key)) {
      const idx = existingMap[key];
      const existingUpdated = rows[idx][updatedIdx];
      const existingTs = existingUpdated ? new Date(existingUpdated).getTime() : 0;
      const incomingTs = obj.updated_at ? new Date(obj.updated_at).getTime() : 0;
      if (incomingTs >= existingTs) {
        rows[idx] = rowArr;
      }
    } else {
      toAppend.push(rowArr);
    }
  });

  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
  if (toAppend.length > 0) {
    const startRow = rows.length + 2;
    sheet.getRange(startRow, 1, toAppend.length, headers.length).setValues(toAppend);
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
