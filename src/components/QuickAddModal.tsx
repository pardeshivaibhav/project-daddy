import { useState, type FormEvent } from 'react';
import { Activity, FileText, PackagePlus, Pill, Receipt } from 'lucide-react';
import { useApp, type ModalRequest } from '../context/AppContext';
import type {
  BillCategory,
  FrequencyType,
  IncidentType,
  MedicineForm,
  SugarContext,
} from '../types';
import {
  BILL_CATEGORY_LABELS,
  INCIDENT_TYPE_LABELS,
  SUGAR_LABELS,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from '../utils/format';
import { calculateStock, formatQty, todayYMD } from '../utils/stock';
import { Modal } from './Modal';

export function QuickAddPicker() {
  const { pickerOpen, setPickerOpen, openModal } = useApp();
  if (!pickerOpen) return null;

  const actions = [
    {
      id: 'quick-vital',
      label: 'Log Vitals',
      sub: 'BP, pulse, sugar, SpO2, weight',
      icon: Activity,
      tone: 'teal',
      onClick: () => openModal({ kind: 'vital' }),
    },
    {
      id: 'quick-incident',
      label: 'Add Incident / Advice',
      sub: 'Symptoms, vitals change, doctor note',
      icon: FileText,
      tone: 'blue',
      onClick: () => openModal({ kind: 'incident' }),
    },
    {
      id: 'quick-bill',
      label: 'Add Bill',
      sub: 'Track medical spend in ₹',
      icon: Receipt,
      tone: 'amber',
      onClick: () => openModal({ kind: 'bill' }),
    },
    {
      id: 'quick-restock',
      label: 'Restock Medicine',
      sub: 'Record order date & quantity',
      icon: PackagePlus,
      tone: 'green',
      onClick: () => openModal({ kind: 'restock' }),
    },
    {
      id: 'quick-new-med',
      label: 'New Medicine',
      sub: 'Add a medicine not in the list',
      icon: Pill,
      tone: 'teal',
      onClick: () => openModal({ kind: 'medicine' }),
    },
  ];

  return (
    <Modal title="Quick Add" onClose={() => setPickerOpen(false)}>
      <div className="list-stack">
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <button
              key={a.id}
              id={a.id}
              type="button"
              className="quick-card"
              onClick={a.onClick}
            >
              <div className={`quick-card-icon ${a.tone}`}>
                <Icon size={20} />
              </div>
              <div>
                <div className="quick-card-label">{a.label}</div>
                <div className="quick-card-sub">{a.sub}</div>
              </div>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function ActiveFormModal() {
  const { modalRequest, closeModal } = useApp();
  if (!modalRequest) return null;

  switch (modalRequest.kind) {
    case 'vital':
      return <VitalFormModal req={modalRequest} onClose={closeModal} />;
    case 'bill':
      return <BillFormModal req={modalRequest} onClose={closeModal} />;
    case 'incident':
      return <IncidentFormModal req={modalRequest} onClose={closeModal} />;
    case 'restock':
      return <RestockFormModal req={modalRequest} onClose={closeModal} />;
    case 'medicine':
      return <MedicineFormModal req={modalRequest} onClose={closeModal} />;
  }
}

/* ==================== 1. Vitals Form ==================== */

function VitalFormModal({ req, onClose }: { req: ModalRequest; onClose: () => void }) {
  const { saveVital, deleteVital, profile, knownNames, showToast } = useApp();
  const existing = req.vital;

  const [recordedAt, setRecordedAt] = useState(
    toDatetimeLocalValue(existing?.recorded_at || new Date().toISOString()),
  );
  const [bpSys, setBpSys] = useState(existing?.bp_systolic?.toString() ?? '');
  const [bpDia, setBpDia] = useState(existing?.bp_diastolic?.toString() ?? '');
  const [pulse, setPulse] = useState(existing?.pulse?.toString() ?? '');
  const [sugar, setSugar] = useState(existing?.sugar_level?.toString() ?? '');
  const [sugarCtx, setSugarCtx] = useState<SugarContext | ''>(existing?.sugar_context ?? '');
  const [spo2, setSpo2] = useState(existing?.spo2?.toString() ?? '');
  const [weight, setWeight] = useState(existing?.weight_kg?.toString() ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [loggedBy, setLoggedBy] = useState(existing?.logged_by ?? profile.display_name);
  const [saving, setSaving] = useState(false);

  const parseOpt = (val: string) => {
    const t = val.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const vals = {
      bp_systolic: parseOpt(bpSys),
      bp_diastolic: parseOpt(bpDia),
      pulse: parseOpt(pulse),
      sugar_level: parseOpt(sugar),
      spo2: parseOpt(spo2),
      weight_kg: parseOpt(weight),
    };
    if (
      vals.bp_systolic === null &&
      vals.bp_diastolic === null &&
      vals.pulse === null &&
      vals.sugar_level === null &&
      vals.spo2 === null &&
      vals.weight_kg === null
    ) {
      showToast('Enter at least one vital measurement', { tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      await saveVital({
        id: existing?.id,
        recorded_at: fromDatetimeLocalValue(recordedAt),
        ...vals,
        sugar_context: vals.sugar_level !== null ? sugarCtx : '',
        notes: notes.trim(),
        logged_by: loggedBy.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={existing ? 'Edit Vitals Entry' : 'Log Vitals'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (window.confirm('Delete this vital record?')) {
                  await deleteVital(existing.id);
                  onClose();
                }
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="vital-form" className="btn btn-primary" disabled={saving} id="vital-save-btn">
            {saving ? 'Saving...' : 'Save Vitals'}
          </button>
        </>
      }
    >
      <form id="vital-form" className="form-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="vital-datetime">Date &amp; Time</label>
          <input
            id="vital-datetime"
            type="datetime-local"
            className="input"
            value={recordedAt}
            onChange={(e) => setRecordedAt(e.target.value)}
            required
          />
          <span className="field-hint">Defaults to now — tap to backdate any entry.</span>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="vital-sys">BP Systolic (mmHg)</label>
            <input
              id="vital-sys"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 120"
              className="input input-mono"
              value={bpSys}
              onChange={(e) => setBpSys(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="vital-dia">BP Diastolic (mmHg)</label>
            <input
              id="vital-dia"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 80"
              className="input input-mono"
              value={bpDia}
              onChange={(e) => setBpDia(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="vital-pulse">Pulse (bpm)</label>
            <input
              id="vital-pulse"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 72"
              className="input input-mono"
              value={pulse}
              onChange={(e) => setPulse(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="vital-spo2">SpO2 (%)</label>
            <input
              id="vital-spo2"
              type="number"
              inputMode="numeric"
              min="50"
              max="100"
              placeholder="e.g. 98"
              className="input input-mono"
              value={spo2}
              onChange={(e) => setSpo2(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="vital-sugar">Sugar Level (mg/dL)</label>
            <input
              id="vital-sugar"
              type="number"
              inputMode="decimal"
              placeholder="e.g. 110"
              className="input input-mono"
              value={sugar}
              onChange={(e) => setSugar(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="vital-weight">Weight (kg)</label>
            <input
              id="vital-weight"
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="e.g. 68.5"
              className="input input-mono"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </div>
        </div>

        {sugar.trim() !== '' && (
          <div className="field">
            <label>Sugar Context</label>
            <div className="chip-row">
              {(['fasting', 'post_meal', 'random'] as SugarContext[]).map((ctx) => (
                <button
                  key={ctx}
                  type="button"
                  className={`chip ${sugarCtx === ctx ? 'active' : ''}`}
                  onClick={() => setSugarCtx(sugarCtx === ctx ? '' : ctx)}
                >
                  {SUGAR_LABELS[ctx]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="vital-logged-by">Logged By (optional)</label>
          <input
            id="vital-logged-by"
            type="text"
            list="family-names-list"
            placeholder="Your name"
            className="input"
            value={loggedBy}
            onChange={(e) => setLoggedBy(e.target.value)}
          />
          <datalist id="family-names-list">
            {knownNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <label htmlFor="vital-notes">Notes (optional)</label>
          <textarea
            id="vital-notes"
            className="textarea"
            placeholder="e.g. Taken after resting 10 min, before morning tea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}

/* ==================== 2. Bill Form ==================== */

function BillFormModal({ req, onClose }: { req: ModalRequest; onClose: () => void }) {
  const { saveBill, deleteBill, profile, knownNames, showToast } = useApp();
  const existing = req.bill;

  const [billDate, setBillDate] = useState(existing?.bill_date || todayYMD());
  const [paidBy, setPaidBy] = useState(existing?.paid_by ?? profile.display_name);
  const [category, setCategory] = useState<BillCategory>(existing?.category || 'medicines');
  const [purpose, setPurpose] = useState(existing?.purpose ?? '');
  const [amount, setAmount] = useState(existing?.amount_inr?.toString() ?? '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!paidBy.trim()) {
      showToast('Enter who paid the bill', { tone: 'error' });
      return;
    }
    if (!purpose.trim()) {
      showToast('Enter purpose of the spend', { tone: 'error' });
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      showToast('Enter a valid amount in ₹', { tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      await saveBill({
        id: existing?.id,
        bill_date: billDate,
        paid_by: paidBy.trim(),
        category,
        purpose: purpose.trim(),
        amount_inr: num,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={existing ? 'Edit Bill' : 'Add Bill'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (window.confirm('Delete this bill?')) {
                  await deleteBill(existing.id);
                  onClose();
                }
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="bill-form" className="btn btn-primary" disabled={saving} id="bill-save-btn">
            {saving ? 'Saving...' : 'Save Bill'}
          </button>
        </>
      }
    >
      <form id="bill-form" className="form-grid" onSubmit={handleSubmit}>
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="bill-date">Date</label>
            <input
              id="bill-date"
              type="date"
              className="input"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="bill-amount">Amount (₹)</label>
            <input
              id="bill-amount"
              type="number"
              step="0.01"
              inputMode="decimal"
              placeholder="e.g. 1450"
              className="input input-mono"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="bill-paid-by">Paid By (Name)</label>
          <input
            id="bill-paid-by"
            type="text"
            list="bill-payer-list"
            placeholder="Type any name"
            className="input"
            value={paidBy}
            onChange={(e) => setPaidBy(e.target.value)}
            required
          />
          <datalist id="bill-payer-list">
            {knownNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          {knownNames.length > 0 && (
            <div className="chip-row" style={{ marginTop: 4 }}>
              {knownNames.slice(0, 6).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`chip ${paidBy.trim() === n ? 'active' : ''}`}
                  onClick={() => setPaidBy(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="field">
          <label>Category</label>
          <div className="chip-row">
            {(Object.keys(BILL_CATEGORY_LABELS) as BillCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {BILL_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="bill-purpose">Purpose</label>
          <input
            id="bill-purpose"
            type="text"
            placeholder="e.g. Apollo Pharmacy monthly order, Dr. Sharma consultation"
            className="input"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            required
          />
        </div>
      </form>
    </Modal>
  );
}

/* ==================== 3. Incident Form ==================== */

function IncidentFormModal({ req, onClose }: { req: ModalRequest; onClose: () => void }) {
  const { saveIncident, deleteIncident, profile, knownNames, showToast } = useApp();
  const existing = req.incident;

  const [occurredAt, setOccurredAt] = useState(
    toDatetimeLocalValue(existing?.occurred_at || new Date().toISOString()),
  );
  const [type, setType] = useState<IncidentType>(
    existing?.type || req.prefillIncidentType || 'doctor_advice',
  );
  const [title, setTitle] = useState(existing?.title ?? req.prefillIncidentTitle ?? '');
  const [details, setDetails] = useState(existing?.details ?? req.prefillIncidentDetails ?? '');
  const [followUp, setFollowUp] = useState(existing?.follow_up_date ?? '');
  const [loggedBy, setLoggedBy] = useState(existing?.logged_by ?? profile.display_name);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Add a short title for this entry', { tone: 'error' });
      return;
    }
    setSaving(true);
    try {
      await saveIncident({
        id: existing?.id,
        occurred_at: fromDatetimeLocalValue(occurredAt),
        type,
        title: title.trim(),
        details: details.trim(),
        follow_up_date: followUp,
        logged_by: loggedBy.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={existing ? 'Edit Incident / Advice' : 'Log Incident or Doctor Advice'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (window.confirm('Delete this incident log?')) {
                  await deleteIncident(existing.id);
                  onClose();
                }
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="incident-form" className="btn btn-primary" disabled={saving} id="incident-save-btn">
            {saving ? 'Saving...' : 'Save Entry'}
          </button>
        </>
      }
    >
      <form id="incident-form" className="form-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="inc-datetime">Date &amp; Time</label>
          <input
            id="inc-datetime"
            type="datetime-local"
            className="input"
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label>Entry Type</label>
          <div className="chip-row">
            {(Object.keys(INCIDENT_TYPE_LABELS) as IncidentType[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${type === t ? 'active' : ''}`}
                onClick={() => setType(t)}
              >
                {INCIDENT_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="inc-title">Title / Summary</label>
          <input
            id="inc-title"
            type="text"
            placeholder="e.g. Cardiologist advised reducing salt; mild dizziness"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="inc-details">Details &amp; Notes</label>
          <textarea
            id="inc-details"
            className="textarea"
            placeholder="Record exact doctor instructions, duration of symptom, dose changes, or test observations..."
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            style={{ minHeight: 110 }}
          />
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="inc-followup">Follow-up Date (optional)</label>
            <input
              id="inc-followup"
              type="date"
              className="input"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inc-logged-by">Logged By (optional)</label>
            <input
              id="inc-logged-by"
              type="text"
              list="inc-names-list"
              placeholder="Your name"
              className="input"
              value={loggedBy}
              onChange={(e) => setLoggedBy(e.target.value)}
            />
            <datalist id="inc-names-list">
              {knownNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== 4. Restock Medicine Form ==================== */

function RestockFormModal({ req, onClose }: { req: ModalRequest; onClose: () => void }) {
  const { activeMedicines, restockMedicine, profile, knownNames, showToast } = useApp();
  const initialMed = req.medicine || activeMedicines[0];

  const [medId, setMedId] = useState(initialMed?.id || '');
  const selected = activeMedicines.find((m) => m.id === medId);

  const [orderDate, setOrderDate] = useState(todayYMD());
  const [packs, setPacks] = useState('1');
  const [qty, setQty] = useState(selected?.pack_size ? String(selected.pack_size) : '');
  const [alsoLogBill, setAlsoLogBill] = useState(true);
  const [cost, setCost] = useState('');
  const [paidBy, setPaidBy] = useState(profile.display_name);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const est = selected ? calculateStock(selected, orderDate <= todayYMD() ? orderDate : todayYMD()) : null;

  const handleMedChange = (newId: string) => {
    setMedId(newId);
    const next = activeMedicines.find((m) => m.id === newId);
    setPacks('1');
    setQty(next?.pack_size ? String(next.pack_size) : '');
  };

  const handlePacksChange = (val: string) => {
    setPacks(val);
    const p = Number(val);
    if (selected?.pack_size && Number.isFinite(p) && p > 0) {
      setQty(String(Math.round(p * selected.pack_size * 100) / 100));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numQty = Number(qty);
    if (!selected) {
      showToast('Select a medicine first', { tone: 'error' });
      return;
    }
    if (!Number.isFinite(numQty) || numQty <= 0) {
      showToast('Enter a valid quantity received/ordered', { tone: 'error' });
      return;
    }
    const costNum = cost.trim() ? Number(cost) : null;
    if (alsoLogBill && costNum !== null && costNum > 0 && !paidBy.trim()) {
      showToast('Enter who paid for the bill entry', { tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      await restockMedicine({
        medicineId: selected.id,
        orderDate,
        quantityAdded: numQty,
        costInr: costNum && Number.isFinite(costNum) && costNum > 0 ? costNum : null,
        paidBy: paidBy.trim(),
        notes: notes.trim(),
        alsoLogBill: Boolean(alsoLogBill && costNum && costNum > 0),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Restock Medicine"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="restock-form" className="btn btn-primary" disabled={saving || !selected} id="restock-save-btn">
            {saving ? 'Saving...' : 'Save Restock'}
          </button>
        </>
      }
    >
      <form id="restock-form" className="form-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="restock-med">Medicine</label>
          <select
            id="restock-med"
            className="select"
            value={medId}
            onChange={(e) => handleMedChange(e.target.value)}
            required
          >
            {activeMedicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.strength ? `(${m.strength})` : ''}
              </option>
            ))}
          </select>
          {selected && est && (
            <span className="field-hint">
              Current est. stock: <strong>{formatQty(est.estimatedRemaining, selected.unit_label)}</strong> ·{' '}
              {est.scheduleLabel}
            </span>
          )}
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="restock-date">Order / Start Date</label>
            <input
              id="restock-date"
              type="date"
              className="input"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              required
            />
            <span className="field-hint">Stock countdown starts from this date.</span>
          </div>
          {selected?.pack_size ? (
            <div className="field">
              <label htmlFor="restock-packs">
                Packs / Bottles ({selected.pack_size} {selected.unit_label} ea.)
              </label>
              <input
                id="restock-packs"
                type="number"
                step="0.5"
                min="0.5"
                inputMode="decimal"
                className="input input-mono"
                value={packs}
                onChange={(e) => handlePacksChange(e.target.value)}
              />
            </div>
          ) : (
            <div className="field">
              <label htmlFor="restock-qty">Total Quantity ({selected?.unit_label || 'units'})</label>
              <input
                id="restock-qty"
                type="number"
                step="1"
                inputMode="numeric"
                placeholder="e.g. 200"
                className="input input-mono"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                required
              />
            </div>
          )}
        </div>

        {selected?.pack_size && (
          <div className="field">
            <label htmlFor="restock-qty">Total Quantity Added ({selected.unit_label})</label>
            <input
              id="restock-qty"
              type="number"
              step="1"
              inputMode="numeric"
              className="input input-mono"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              required
            />
            {est && (
              <span className="field-hint">
                New total on {orderDate}:{' '}
                <strong>
                  {formatQty(est.estimatedRemaining + (Number(qty) || 0), selected.unit_label)}
                </strong>
              </span>
            )}
          </div>
        )}

        <div className="toggle-row">
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>Also log in Bills</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Adds a matching Medicines expense if you enter a cost
            </div>
          </div>
          <button
            type="button"
            className={`switch ${alsoLogBill ? 'on' : ''}`}
            onClick={() => setAlsoLogBill(!alsoLogBill)}
            aria-label="Toggle auto bill logging"
          />
        </div>

        {alsoLogBill && (
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="restock-cost">Cost (₹, optional)</label>
              <input
                id="restock-cost"
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 680"
                className="input input-mono"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="restock-paid-by">Paid By</label>
              <input
                id="restock-paid-by"
                type="text"
                list="restock-payer-list"
                placeholder="Type any name"
                className="input"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
              />
              <datalist id="restock-payer-list">
                {knownNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="restock-notes">Notes (optional)</label>
          <input
            id="restock-notes"
            type="text"
            placeholder="e.g. Apollo Pharmacy order #..."
            className="input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}

/* ==================== 5. Add / Edit Medicine Form ==================== */

function MedicineFormModal({ req, onClose }: { req: ModalRequest; onClose: () => void }) {
  const { saveMedicine, deleteMedicine, db, showToast } = useApp();
  const existing = req.medicine;

  const currentEst = existing ? calculateStock(existing) : null;

  const [name, setName] = useState(existing?.name ?? '');
  const [strength, setStrength] = useState(existing?.strength ?? '');
  const [form, setForm] = useState<MedicineForm>(existing?.form ?? 'tablet');
  const [unitLabel, setUnitLabel] = useState(existing?.unit_label ?? 'tab');
  const [packSize, setPackSize] = useState(existing?.pack_size?.toString() ?? '');
  const [dosePerIntake, setDosePerIntake] = useState(existing?.dose_per_intake?.toString() ?? '1');
  const [frequencyType, setFrequencyType] = useState<FrequencyType>(existing?.frequency_type ?? 'daily');
  const [timesPerDay, setTimesPerDay] = useState(existing?.times_per_day?.toString() ?? '1');
  const [lowStockDays, setLowStockDays] = useState(
    existing?.low_stock_days?.toString() ?? String(db.settings.default_low_stock_days || 7),
  );
  const [stockNow, setStockNow] = useState(
    existing ? String(currentEst?.estimatedRemaining ?? existing.stock_on_hand) : '0',
  );
  const [anchorDate, setAnchorDate] = useState(todayYMD());
  const [active, setActive] = useState(existing?.active ?? true);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const handleFormSelect = (nextForm: MedicineForm) => {
    setForm(nextForm);
    if (nextForm === 'tablet') setUnitLabel('tab');
    else if (nextForm === 'capsule') setUnitLabel('cap');
    else if (nextForm === 'syrup') setUnitLabel('ml');
    else if (nextForm === 'drops') setUnitLabel('drops');
    else if (nextForm === 'injection') setUnitLabel('vial');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Enter medicine name', { tone: 'error' });
      return;
    }
    const dose = Number(dosePerIntake) || 1;
    const times = Number(timesPerDay) || 1;
    const freqLabelMap: Record<FrequencyType, string> = {
      daily: times === 1 ? 'Once daily' : `${dose} ${unitLabel} × ${times}/day`,
      weekdays: times === 1 ? 'Mon–Fri once daily' : `Mon–Fri × ${times}/day`,
      alternate_day: 'Alternate days',
      weekly: 'Once weekly',
      as_needed: 'As needed',
    };

    setSaving(true);
    try {
      await saveMedicine({
        id: existing?.id,
        name: name.trim(),
        strength: strength.trim(),
        form,
        unit_label: unitLabel.trim() || 'tab',
        pack_size: packSize.trim() ? Number(packSize) : null,
        dose_per_intake: dose,
        frequency_type: frequencyType,
        times_per_day: times,
        timing_note: freqLabelMap[frequencyType],
        low_stock_days: Math.max(1, Number(lowStockDays) || 7),
        stock_on_hand: Math.max(0, Number(stockNow) || 0),
        stock_anchor_date: anchorDate || todayYMD(),
        active,
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={existing ? 'Edit Medicine & Stock' : 'Add New Medicine'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (window.confirm(`Remove ${existing.name} from the list?`)) {
                  await deleteMedicine(existing.id);
                  onClose();
                }
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="med-form" className="btn btn-primary" disabled={saving} id="med-save-btn">
            {saving ? 'Saving...' : 'Save Medicine'}
          </button>
        </>
      }
    >
      <form id="med-form" className="form-grid" onSubmit={handleSubmit}>
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="med-name">Medicine Name</label>
            <input
              id="med-name"
              type="text"
              placeholder="e.g. Dytor 10"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="med-strength">Strength / Type (optional)</label>
            <input
              id="med-strength"
              type="text"
              placeholder="e.g. 20 mg, PR"
              className="input"
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor="med-form-type">Form</label>
            <select
              id="med-form-type"
              className="select"
              value={form}
              onChange={(e) => handleFormSelect(e.target.value as MedicineForm)}
            >
              <option value="tablet">Tablet</option>
              <option value="capsule">Capsule</option>
              <option value="syrup">Syrup</option>
              <option value="drops">Drops</option>
              <option value="injection">Injection</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="med-unit">Unit</label>
            <input
              id="med-unit"
              type="text"
              className="input"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="med-pack">Pack / Bottle Size</label>
            <input
              id="med-pack"
              type="number"
              inputMode="decimal"
              placeholder="e.g. 15 or 120"
              className="input input-mono"
              value={packSize}
              onChange={(e) => setPackSize(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor="med-freq">Schedule</label>
            <select
              id="med-freq"
              className="select"
              value={frequencyType}
              onChange={(e) => setFrequencyType(e.target.value as FrequencyType)}
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Mon–Fri only</option>
              <option value="alternate_day">Alternate day</option>
              <option value="weekly">Weekly</option>
              <option value="as_needed">As needed</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="med-dose">Dose ({unitLabel})</label>
            <input
              id="med-dose"
              type="number"
              step="0.5"
              inputMode="decimal"
              className="input input-mono"
              value={dosePerIntake}
              onChange={(e) => setDosePerIntake(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="med-times">Times / Day</label>
            <input
              id="med-times"
              type="number"
              min="1"
              max="12"
              inputMode="numeric"
              className="input input-mono"
              value={timesPerDay}
              onChange={(e) => setTimesPerDay(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor="med-stock">Stock Count ({unitLabel})</label>
            <input
              id="med-stock"
              type="number"
              step="0.5"
              inputMode="decimal"
              className="input input-mono"
              value={stockNow}
              onChange={(e) => setStockNow(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="med-anchor">As of Date</label>
            <input
              id="med-anchor"
              type="date"
              className="input"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="med-alert-days">Refill Alert (days)</label>
            <input
              id="med-alert-days"
              type="number"
              min="1"
              max="60"
              inputMode="numeric"
              className="input input-mono"
              value={lowStockDays}
              onChange={(e) => setLowStockDays(e.target.value)}
            />
          </div>
        </div>

        <div className="toggle-row">
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>Active Medicine</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Turn off if temporarily stopped by doctor
            </div>
          </div>
          <button
            type="button"
            className={`switch ${active ? 'on' : ''}`}
            onClick={() => setActive(!active)}
            aria-label="Toggle medicine active"
          />
        </div>

        <div className="field">
          <label htmlFor="med-notes">Notes</label>
          <textarea
            id="med-notes"
            className="textarea"
            placeholder="Timing tips, pack info, or pharmacy notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
